import { sharedCache } from '@/lib/cache'
import { createPublicClient } from '@/lib/supabase/public'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { normalize } from '@/lib/scrapers/group-match'
import { fuzzyMatches, holds, matchRank } from '@/lib/search/fuzzy'
import { askedKind, withoutLinks, type Asked } from '@/lib/search/kinds'
import { isOnlyGuess, rankGroups, resolveQuery, type Resolved } from '@/lib/search/resolve'
import { getYoutubeFans } from '@/lib/sources/queries'

/**
 * Échappe une saisie user pour un `.ilike()` PostgREST : neutralise les
 * wildcards `%`/`_` et retire les virgules (elles cassent les chaînes `.or()`).
 * Une apostrophe vaut toutes les autres : « can't kill me » est écrit « CAN’T KILL ME ».
 */
export function sanitizeIlike(q: string): string {
  return q
    .replace(/,/g, ' ')
    .replace(/[\\%_]/g, (m) => `\\${m}`)
    .replace(/['‘’ʼ´`′]/g, '_')
    .trim()
    .slice(0, 80)
}

/** Entre deux mots : une espace, comme tapée, ou n'importe quoi. */
type Gap = ' ' | '%'

/**
 * Les motifs à chercher dans un titre. « Séoul » se cherche aussi « Seoul » : les villes sont
 * écrites en anglais. Avec « % », « hyunjin dang » trouve « Hyunjin – Dang ».
 */
function patternsOf(words: string, gap: Gap): string[] {
  const plain = words
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .normalize('NFC')
  return [...new Set([words, plain])]
    .map(sanitizeIlike)
    .filter((text) => text.length >= 2)
    .map((text) => `%${text.replace(/\s+/g, gap)}%`)
}

const byId = <T extends { id: string }>(rows: readonly T[]): T[] => [
  ...new Map(rows.map((row) => [row.id, row])).values(),
]

const GROUP_SELECT =
  'id, slug, artist_slug, name, agency, image_url, color_hex, is_solo, name_aliases, other_names'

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

/** Une fiche par personne, avec tous ses noms : « Karina », « Yu Ji-min », « 카리나 », « カリナ ». */
const searchMemberList = sharedCache(
  async () =>
    fetchAllRows((from, to) =>
      createPublicClient()
        .from('members')
        .select('id, slug, stage_name, real_name, other_names, photo_url, groups!inner(name)')
        .is('canonical_id', null)
        .not('slug', 'is', null)
        .order('id')
        .range(from, to),
    ),
  ['search-member-list'],
  { revalidate: 3600, tags: ['members'] },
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
        .select('id, slug, artist_slug, name, image_url, is_solo, name_aliases, other_names'),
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
          id: g.id,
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
          aliases: [...g.name_aliases, ...g.other_names].map(normalize).filter(Boolean),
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
  releases: number
  events: number
}

/** Ce que les mots disent d'eux-mêmes, et ce qu'a sorti l'artiste qu'ils nomment. */
interface Found<T> {
  written: T[]
  theirs: T[]
}

/**
 * Tout ce qui répond à une saisie. « concert tokyo » ou « twice comeback » disent aussi ce qu'on
 * veut voir : ces mots ne sont dans aucun titre, et la recherche ne montrait que le groupe, ou rien.
 */
export async function searchAll(query: string, limits: SearchLimits) {
  const q = query.trim()
  const asked = askedKind(q)
  const only = (kind: Asked['kind']): SearchLimits => ({
    groups: limits.groups,
    members: 0,
    mvs: kind === 'mv' ? limits.mvs : 0,
    releases: kind === 'release' ? limits.releases : 0,
    events: kind === 'concert' ? limits.events : 0,
  })
  const [all, theirs] = await Promise.all([
    find(q, limits),
    asked && find(asked.rest, only(asked.kind), asked),
  ])
  if (!theirs) return all
  return {
    groups: all.groups.length > 0 ? all.groups : theirs.groups,
    members: all.members,
    mvs: byId([...theirs.mvs, ...all.mvs]).slice(0, limits.mvs),
    releases: byId([...theirs.releases, ...all.releases]).slice(0, limits.releases),
    events: byId([...theirs.events, ...all.events]).slice(0, limits.events),
  }
}

/** Ce que la saisie désigne se décide une seule fois, pour toutes les sortes. */
async function find(q: string, limits: SearchLimits, asked?: Asked) {
  if (!q && !asked?.country) return { groups: [], members: [], mvs: [], releases: [], events: [] }
  const [all, fans] = await Promise.all([searchGroupList(), getYoutubeFans()])
  const resolved = resolveQuery(q, all)
  const { confidence, groupIds } = resolved
  let text = q
  if (asked) {
    // « stray kids world tour » : le nom une fois lu, « world » ne se cherche pas dans les titres.
    resolved.titleWords = withoutLinks(resolved.titleWords)
    text = withoutLinks(q.split(/\s+/)).join(' ')
  }
  const nothing = { written: [], theirs: [] }
  const inTitles = (gap: Gap) =>
    Promise.all([
      limits.mvs > 0 ? findMvs(text, resolved, limits.mvs, gap) : nothing,
      limits.releases > 0 ? findReleases(text, resolved, gap) : nothing,
      limits.events > 0 ? findEvents(text, resolved, gap, asked) : nothing,
    ])
  const [people, exactly] = await Promise.all([
    limits.members > 0 ? findMembers(q, resolved) : { members: [], isGuess: false },
    inTitles(' '),
  ])
  // Deuxième lecture seulement si rien ne répond : « love me » trouverait sinon « Beloved Summer ».
  const isEmpty = exactly.every(({ written, theirs }) => written.length + theirs.length === 0)
  const [mvs, releases, events] = isEmpty && /\S\s+\S/.test(text) ? await inTitles('%') : exactly

  // « séoul » ressemble à Seulgi, mais c'est la ville : une faute de frappe ne se suppose que
  // si les mots ne sont écrits nulle part.
  const isWritten = [mvs, releases, events].some(({ written }) => written.length > 0)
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
    members: people.isGuess && isWritten ? [] : people.members.slice(0, limits.members),
    mvs: pick(mvs, limits.mvs),
    releases: pick(releases, limits.releases),
    events: pick(events, limits.events),
  }
}

/** « ive » est dans « Drive » et « live » : à trois lettres, un nom reconnu suffit. */
const isTooShort = (q: string, { confidence, groupIds }: Resolved) =>
  confidence === 'named' && groupIds.length > 0 && /^[a-z0-9]{1,3}$/.test(normalize(q))

const MV_SELECT =
  'id, slug, title, singers, type, start_at, source_url, groups!inner(name, slug, artist_slug)'

async function findMvs(q: string, resolved: Resolved, limit: number, gap: Gap) {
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
    : patternsOf(q, gap).map((pattern) => mvs().ilike('title', pattern))
  const { groupIds, titleWords } = resolved
  const theirs = titleWords.reduce(
    (query, word) => query.ilike('title', `%${sanitizeIlike(word)}%`),
    mvs().in('group_id', groupIds),
  )
  return read(written, groupIds.length > 0 ? theirs : null)
}

const EVENT_SELECT =
  'id, group_id, slug, title, singers, type, start_at, end_at, status, episode_number, source_url, stage_url, teaser_url, apple_music_id, apple_music_world_id, groups!inner(slug, artist_slug, name, color_hex, image_url, image_landscape, banner_url, debut_date, discreet)'
const PAST_DAYS = 30
/** Une tournée mondiale a 26 dates. */
const POOL = 60

type Dated = { start_at: string; end_at: string | null }
// Un concert de deux soirs est encore à venir le second.
const isPast = (e: Dated) => Date.parse(e.end_at ?? e.start_at) < Date.now() - 86_400_000

/** Ce qui vient, du plus proche au plus lointain, puis ce qui est passé, du plus récent. */
function soonFirst<T extends Dated>(rows: readonly T[]): T[] {
  const sorted = rows.toSorted((a, b) => a.start_at.localeCompare(b.start_at))
  return [...sorted.filter((e) => !isPast(e)), ...sorted.filter(isPast).reverse()]
}

/** Les sorties, sans limite d'âge : elles ont leur page. « Lemonade » n'en trouvait aucune. */
async function findReleases(q: string, resolved: Resolved, gap: Gap) {
  const releases = () =>
    createPublicClient()
      .from('events')
      .select(`${EVENT_SELECT}, release_pages(kind)`)
      .eq('type', 'release')
      .eq('hidden', false)
      .order('start_at', { ascending: false })
      .limit(POOL)
  const written = isTooShort(q, resolved)
    ? []
    : patternsOf(q, gap).map((pattern) => releases().ilike('title', pattern))
  const { groupIds, titleWords } = resolved
  const theirs = titleWords.reduce(
    (query, word) => query.ilike('title', `%${sanitizeIlike(word)}%`),
    releases().in('group_id', groupIds),
  )
  const found = await read(written, groupIds.length > 0 ? theirs : null)
  return { written: soonFirst(found.written), theirs: soonFirst(found.theirs) }
}

/** Les émissions et les concerts : ce qui vient, et le mois passé. */
async function findEvents(q: string, resolved: Resolved, gap: Gap, concerts?: Asked) {
  const events = () => {
    const dated = createPublicClient()
      .from('events')
      .select(EVENT_SELECT)
      .eq('hidden', false)
      .gte('start_at', new Date(Date.now() - PAST_DAYS * 86_400_000).toISOString())
      .order('start_at')
      .limit(POOL)
    if (!concerts) return dated.not('type', 'in', '(mv,release)')
    const shows = dated.eq('type', 'concert')
    return concerts.country ? shows.eq('country', concerts.country) : shows
  }
  const written = isTooShort(q, resolved)
    ? []
    : q
      ? patternsOf(q, gap).map((pattern) => events().ilike('title', pattern))
      : // « concert japon » : toutes celles du pays.
        [events()]
  const { groupIds, titleWords } = resolved
  const theirs = titleWords.reduce(
    (query, word) => query.ilike('title', `%${sanitizeIlike(word)}%`),
    events().in('group_id', groupIds),
  )
  const found = await read(written, groupIds.length > 0 ? theirs : null)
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

/**
 * Les membres du groupe nommé, puis ceux qui portent ce nom : de scène, d'état civil, ou dans un
 * autre alphabet. `isGuess` : personne ne le porte, on a supposé une faute de frappe.
 */
async function findMembers(
  q: string,
  { groupIds, titleWords, confidence }: Resolved,
): Promise<{ members: FoundMember[]; isGuess: boolean }> {
  const key = normalize(q)
  if (!key) return { members: [], isGuess: false }
  const [everyone, rosters] = await Promise.all([
    searchMemberList(),
    confidence === 'named' && groupIds.length > 0
      ? createPublicClient()
          .from('members')
          // Une soliste est aussi de son groupe : sans sa fiche principale, « blackpink » ne
          // montrait aucun membre, et « twice » cinq sur neuf.
          .select(
            'id, slug, stage_name, real_name, photo_url, status, groups!inner(name), canonical:canonical_id(id, slug, photo_url)',
          )
          .in('group_id', groupIds)
          .order('stage_name')
      : { data: [], error: null },
  ])
  if (rosters.error) throw rosters.error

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
  const toFound = (m: Searchable): FoundMember => ({
    id: m.id,
    slug: m.slug,
    name: m.stage_name,
    photo: m.photo_url,
    group: m.groups.name,
  })
  const named = everyone
    .flatMap((member) => {
      const rank = nameRank(member, key)
      return rank === null ? [] : [{ member, rank }]
    })
    .sort((a, b) => a.rank - b.rank || a.member.stage_name.localeCompare(b.member.stage_name))
    .map(({ member }) => toFound(member))
  const found = byId([...ofGroup, ...named])
  if (found.length > 0) return { members: found, isGuess: false }
  return {
    members: everyone
      .filter(({ stage_name }) => fuzzyMatches(key, normalize(stage_name)))
      .map(toFound),
    isGuess: true,
  }
}

type Searchable = Awaited<ReturnType<typeof searchMemberList>>[number]

/** À ressemblance égale, le nom de scène passe devant les autres. */
function nameRank({ stage_name, real_name, other_names }: Searchable, key: string): number | null {
  const ranks = [stage_name, real_name ?? '', ...(other_names ?? [])].flatMap((name, i) => {
    const text = normalize(name)
    return holds(text, key) ? [matchRank(key, text) + (i === 0 ? 0 : 0.5)] : []
  })
  return ranks.length > 0 ? Math.min(...ranks) : null
}
