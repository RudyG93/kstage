import { sharedCache } from '@/lib/cache'
import { createPublicClient } from '@/lib/supabase/public'
import { getAllMembers } from '@/lib/members/queries'
import { normalize } from '@/lib/scrapers/group-match'
import { fuzzyMatches, matchRank } from '@/lib/search/fuzzy'
import { isOnlyGuess, rankGroups, resolveQuery, type Resolved } from '@/lib/search/resolve'
import { getYoutubeFans } from '@/lib/sources/queries'

/**
 * Échappe une saisie user pour un `.ilike()` PostgREST : neutralise les
 * wildcards `%`/`_` et retire les virgules (elles cassent les chaînes `.or()`).
 */
export function sanitizeIlike(q: string): string {
  return q
    .replace(/,/g, ' ')
    .replace(/[\\%_]/g, (m) => `\\${m}`)
    .trim()
    .slice(0, 80)
}

/** « Séoul » se cherche aussi « Seoul » : les villes sont écrites en anglais. */
function spellingsOf(words: string): string[] {
  const plain = words
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .normalize('NFC')
  return [...new Set([words, plain])].map(sanitizeIlike).filter((text) => text.length >= 2)
}

const byId = <T extends { id: string }>(rows: readonly T[]): T[] => [
  ...new Map(rows.map((row) => [row.id, row])).values(),
]

const GROUP_SELECT =
  'id, slug, artist_slug, name, agency, image_url, color_hex, is_solo, name_aliases'

/**
 * Tous les artistes, gardés en mémoire : une recherche les relit à chaque frappe, et ils ne
 * changent presque jamais (tag `groups`, comme `getGroupsCached`).
 */
const searchGroupList = sharedCache(
  async () => {
    const { data, error } = await createPublicClient().from('groups').select(GROUP_SELECT)
    if (error) throw error
    return data
  },
  ['search-group-list'],
  { revalidate: 3600, tags: ['groups'] },
)

/**
 * Liste complète des groupes pour la recherche header CÔTÉ CLIENT :
 * envoyée une fois, filtrée localement à chaque frappe → « aespa » instantané,
 * zéro round-trip serveur pour le segment groupes. Pré-triée par notoriété
 * (subs YouTube). Cache 1h, tag `groups`.
 */
export const allGroupsForClient = sharedCache(
  async () => {
    const supabase = createPublicClient()
    const [{ data: groups }, subs] = await Promise.all([
      supabase
        .from('groups')
        .select('id, slug, artist_slug, name, image_url, is_solo, name_aliases'),
      getYoutubeFans(),
    ])
    // Solistes : la PHOTO self-hostée vit sur le membre (le slug, lui, est
    // maintenant sur groups.artist_slug — 0068). Un soliste apparaissait en
    // DOUBLE (groupe + membre) dans le dropdown, avec deux photos et deux
    // hrefs vers la même page (retour Rudy 2026-07-17).
    const soloIds = (groups ?? []).filter((g) => g.is_solo).map((g) => g.id)
    const { data: soloMembers } = soloIds.length
      ? await supabase
          .from('members')
          .select('group_id, photo_url')
          .in('group_id', soloIds)
          .is('canonical_id', null)
          .not('slug', 'is', null)
      : { data: [] as { group_id: string; photo_url: string | null }[] }
    const soloByGroup = new Map((soloMembers ?? []).map((m) => [m.group_id, m]))
    return (groups ?? [])
      .map((g) => ({ g, subs: subs.get(g.id) ?? 0 }))
      .sort((a, b) => b.subs - a.subs)
      .map(({ g }) => {
        const solo = g.is_solo ? soloByGroup.get(g.id) : undefined
        return {
          slug: g.slug,
          name: g.name,
          image: solo?.photo_url ?? g.image_url,
          isSolo: g.is_solo,
          // Href canonique d'un soliste (/groups/[slug] redirige déjà dessus).
          artistSlug: g.artist_slug,
          // Alias NORMALISÉS côté serveur : le filtre du header utilise un
          // `normLite` en `[^a-z0-9]`, qui réduit « 방탄소년단 » à la chaîne
          // vide. On envoie donc la forme déjà comparable, et le client se
          // contente d'un includes().
          aliases: (g.name_aliases ?? []).map(normalize).filter((a) => a.length > 0),
        }
      })
  },
  ['all-groups-client'],
  { revalidate: 3600, tags: ['groups'] },
)

/** Combien de réponses par sorte. Zéro : on ne la cherche pas. */
export interface SearchLimits {
  groups: number
  members: number
  mvs: number
  events: number
}

/** Ce que les mots disent d'eux-mêmes, et ce qu'a sorti l'artiste qu'ils nomment. */
interface Found<T> {
  written: T[]
  theirs: T[]
}

/** Tout ce qui répond à une saisie. Ce qu'elle désigne se décide une seule fois, pour les quatre. */
export async function searchAll(query: string, limits: SearchLimits) {
  const q = query.trim()
  if (!q) return { groups: [], members: [], mvs: [], events: [] }
  const [all, fans] = await Promise.all([searchGroupList(), getYoutubeFans()])
  const resolved = resolveQuery(q, all)
  const { confidence, groupIds } = resolved
  const nothing = { written: [], theirs: [] }
  const [members, mvs, events] = await Promise.all([
    limits.members > 0 ? findMembers(q, resolved, limits.members) : [],
    limits.mvs > 0 ? findMvs(q, resolved, limits.mvs) : nothing,
    limits.events > 0 ? findEvents(q, resolved) : nothing,
  ])

  // « séoul » ressemble à Seulgi, mais c'est la ville : une faute de frappe ne se suppose que
  // si les mots ne sont écrits nulle part.
  const isWritten = mvs.written.length + events.written.length > 0
  const pick = <T extends { id: string }>({ written, theirs }: Found<T>, limit: number): T[] => {
    if (confidence === 'named') return byId([...theirs, ...written]).slice(0, limit)
    if (confidence === 'guess' && isWritten) return written.slice(0, limit)
    return byId([...written, ...theirs]).slice(0, limit)
  }
  // « twice strategy » n'est le nom de personne, mais nomme TWICE.
  const named = confidence === 'named' ? all.filter(({ id }) => groupIds.includes(id)) : []
  const ranked = rankGroups(all, fans, q, limits.groups)
  const isSure = ranked.length > 0 && !isOnlyGuess(all, q)
  const groups = isSure || (named.length === 0 && !isWritten) ? ranked : named
  return {
    groups: groups.slice(0, limits.groups),
    members,
    mvs: pick(mvs, limits.mvs),
    events: pick(events, limits.events),
  }
}

/** « ive » est dans « Drive » et « live » : à trois lettres, un nom reconnu suffit. */
const isTooShort = (q: string, { confidence, groupIds }: Resolved) =>
  confidence === 'named' && groupIds.length > 0 && /^[a-z0-9]{1,3}$/.test(normalize(q))

const MV_SELECT = 'id, slug, title, type, start_at, source_url, groups!inner(name, slug)'

async function findMvs(q: string, resolved: Resolved, limit: number) {
  const mvs = () =>
    createPublicClient()
      .from('events')
      .select(MV_SELECT)
      .eq('type', 'mv')
      .eq('mv_kind', 'main')
      .eq('hidden', false)
      .order('start_at', { ascending: false })
      .limit(limit)
  const written = isTooShort(q, resolved)
    ? []
    : spellingsOf(q).map((words) => mvs().ilike('title', `%${words}%`))
  const { groupIds, titleWords } = resolved
  const theirs = titleWords.reduce(
    (query, word) => query.ilike('title', `%${sanitizeIlike(word)}%`),
    mvs().in('group_id', groupIds),
  )
  return read(written, groupIds.length > 0 ? theirs : null)
}

const EVENT_SELECT =
  'id, group_id, slug, title, type, start_at, end_at, status, episode_number, source_url, stage_url, teaser_url, apple_music_id, apple_music_world_id, groups!inner(slug, artist_slug, name, color_hex, image_url, image_landscape, banner_url, debut_date, discreet)'
const PAST_DAYS = 30
/** Une tournée mondiale a 26 dates. */
const POOL = 60

/** Ce qui vient, du plus proche au plus lointain, puis ce qui vient de passer. */
async function findEvents(q: string, resolved: Resolved) {
  const now = Date.now()
  const events = () =>
    createPublicClient()
      .from('events')
      .select(EVENT_SELECT)
      .neq('type', 'mv')
      .eq('hidden', false)
      .gte('start_at', new Date(now - PAST_DAYS * 86_400_000).toISOString())
      .order('start_at')
      .limit(POOL)
  const written = isTooShort(q, resolved)
    ? []
    : spellingsOf(q).map((words) => events().ilike('title', `%${words}%`))
  const { groupIds, titleWords } = resolved
  const theirs = titleWords.reduce(
    (query, word) => query.ilike('title', `%${sanitizeIlike(word)}%`),
    events().in('group_id', groupIds),
  )
  const found = await read(written, groupIds.length > 0 ? theirs : null)
  // Un concert de deux soirs est encore à venir le second.
  const isPast = (e: { start_at: string; end_at: string | null }) =>
    Date.parse(e.end_at ?? e.start_at) < now - 86_400_000
  const soonFirst = <T extends { start_at: string; end_at: string | null }>(rows: readonly T[]) => [
    ...rows.filter((e) => !isPast(e)),
    ...rows.filter(isPast).reverse(),
  ]
  return { written: soonFirst(found.written), theirs: soonFirst(found.theirs) }
}

async function read<T extends { id: string }>(
  written: readonly PromiseLike<{ data: T[] | null; error: unknown }>[],
  theirs: PromiseLike<{ data: T[] | null; error: unknown }> | null,
): Promise<Found<T>> {
  const [own, ...others] = await Promise.all([theirs ?? { data: [], error: null }, ...written])
  for (const { error } of [own, ...others]) if (error) throw error
  return { written: byId(others.flatMap(({ data }) => data ?? [])), theirs: own.data ?? [] }
}

export interface FoundMember {
  id: string
  slug: string | null
  name: string
  photo: string | null
  group: string | null
}

const isActiveFirst = (a: { status: string }, b: { status: string }) =>
  Number(b.status === 'active') - Number(a.status === 'active')

/** Les membres du groupe nommé, puis ceux qui portent ce nom, scène ou état civil. */
async function findMembers(
  q: string,
  { groupIds, titleWords, confidence }: Resolved,
  limit: number,
): Promise<FoundMember[]> {
  const supabase = createPublicClient()
  const key = normalize(q)
  if (!key) return []
  const [everyone, rosters, realNames] = await Promise.all([
    getAllMembers(),
    confidence === 'named' && groupIds.length > 0
      ? supabase
          .from('members')
          // Une soliste est aussi de son groupe : sans sa fiche principale, « blackpink » ne
          // montrait aucun membre, et « twice » cinq sur neuf.
          .select(
            'id, slug, stage_name, real_name, photo_url, status, groups!inner(name), canonical:canonical_id(id, slug, photo_url)',
          )
          .in('group_id', groupIds)
          .order('stage_name')
      : { data: [], error: null },
    supabase
      .from('members')
      .select('id, slug, stage_name, photo_url, groups!inner(name)')
      .is('canonical_id', null)
      .not('slug', 'is', null)
      .ilike('real_name', `%${sanitizeIlike(q)}%`)
      .order('stage_name')
      .limit(limit),
  ])
  if (rosters.error) throw rosters.error
  if (realNames.error) throw realNames.error

  const ofGroup = rosters.data
    .filter(({ stage_name, real_name }) =>
      titleWords.every((word) =>
        [stage_name, real_name ?? ''].some((name) => normalize(name).includes(normalize(word))),
      ),
    )
    .toSorted(isActiveFirst)
    .map((m) => ({
      id: m.canonical?.id ?? m.id,
      slug: m.canonical?.slug ?? m.slug,
      name: m.stage_name,
      photo: m.photo_url ?? m.canonical?.photo_url ?? null,
      group: m.groups.name,
    }))
  const rank = ({ stage_name }: { stage_name: string }) => matchRank(key, normalize(stage_name))
  const alike = everyone
    .filter(({ stage_name }) => normalize(stage_name).includes(key))
    .sort((a, b) => rank(a) - rank(b) || a.stage_name.localeCompare(b.stage_name))
  const named = [...alike, ...realNames.data].map((m) => ({
    id: m.id,
    slug: m.slug,
    name: m.stage_name,
    photo: m.photo_url,
    group: m.groups?.name ?? null,
  }))
  const found = byId([...ofGroup, ...named])
  if (found.length > 0) return found.slice(0, limit)
  // Rien de franc : on suppose une faute de frappe.
  return everyone
    .filter(({ stage_name }) => fuzzyMatches(key, normalize(stage_name)))
    .slice(0, limit)
    .map((m) => ({
      id: m.id,
      slug: m.slug,
      name: m.stage_name,
      photo: m.photo_url,
      group: m.groups?.name ?? null,
    }))
}
