import {
  SPOTLIGHT_NEXT_DAYS,
  SPOTLIGHT_PAST_DAYS,
  type SpotlightRelease,
} from '@/lib/groups/spotlight'
import { isByUnit, type Unit } from '@/lib/groups/unit-dates'
import { isOwnClip } from '@/lib/members/own-clips'
import { matchesGroup } from '@/lib/scrapers/group-match'
import { songTitleKey } from '@/lib/scrapers/song-key'
import { sharedCache } from '@/lib/cache'
import { COMMUNITY_OPEN } from '@/lib/features'
import { createPublicClient } from '@/lib/supabase/public'
import { isSungBy } from './listen'
import { pickNearest } from './nearest'
import { STAGE_VIDEO, stagesIn } from './stage-video'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { createClient } from '@/lib/supabase/server'
import { visitorCountry } from '@/lib/visitor-country'
import { getViewerTimeZone } from '@/lib/profiles/timezone'
import { eventDays, getMonthRangeInZone, isAhead, kstDayBounds, kstDayKey } from './date'
import type { Database } from '@/types/database'

type EventType = Database['public']['Enums']['event_type']

const EVENT_SELECT =
  'id, group_id, slug, title, singers, type, start_at, end_at, status, episode_number, source_url, stage_url, teaser_url, apple_music_id, apple_music_world_id, groups!inner(slug, artist_slug, name, color_hex, image_url, image_landscape, banner_url, debut_date, discreet)'

// Predicate appliqué partout sauf getGroupMvs (cf. matrice §8 SCRAPING.md) :
// les MVs `main` + les non-MV (mv_kind=NULL) sont visibles. Les versions
// performance/member/other_version sont filtrées.
// Exporté pour les contextes sans cookies (feed iCal service-role).
export const isMainOrNonMv = 'mv_kind.eq.main,mv_kind.is.null'

/**
 * Ce qui vient, à trier ensuite avec `isAhead`. Une sortie sans heure vaut toute la
 * journée, partout : le jour rangé à minuit à Séoul finit 41 heures plus tard à
 * Los Angeles. Le dernier soir d'un concert aussi.
 */
function aheadClause(): string {
  const now = Date.now()
  const dayBefore = new Date(now - 42 * 3_600_000).toISOString()
  return [
    `start_at.gte.${new Date(now).toISOString()}`,
    `and(status.eq.tentative,type.eq.release,start_at.gte.${dayBefore})`,
    `and(type.eq.concert,end_at.gte.${dayBefore})`,
  ].join()
}

/**
 * Prochains events. Les CONCERTS n'y sont que si on les demande : une tournée
 * mondiale aligne 25 dates, elle noierait la file « à venir » de quiconque suit
 * le groupe. Ils ont leur page (/concerts) et leur bloc sur la page groupe.
 *
 * Sans groupe demandé, la liste est générale : les artistes discrets
 * (`lib/groups/prominence`) n'y sont pas. Contrat `tests/contracts/discreet`.
 */
export async function getUpcomingEvents({
  types,
  groupIds,
  limit = 50,
}: {
  types?: readonly EventType[]
  groupIds?: string[]
  limit?: number
} = {}) {
  const [supabase, timeZone] = await Promise.all([createClient(), getViewerTimeZone()])
  let query = supabase
    .from('events')
    .select(EVENT_SELECT)
    .eq('hidden', false)
    .or(aheadClause())
    .or(isMainOrNonMv)
    .order('start_at', { ascending: true })
    .limit(limit)

  query = groupIds ? query.in('group_id', groupIds) : query.eq('groups.discreet', false)
  query =
    types && types.length > 0
      ? query.in('type', types as EventType[])
      : query.neq('type', 'concert')

  const { data, error } = await query
  if (error) throw error
  return data.filter((event) => isAhead(event, timeZone))
}

export async function getEventsForMonth({
  year,
  month,
  timeZone = 'Asia/Seoul',
  types,
  withDiscreet = false,
}: {
  year: number
  month: number
  /** Fuseau qui DESSINE la grille : les jours sont les siens. */
  timeZone?: string
  types?: readonly EventType[]
  /** Le calendrier les charge, puis ne les montre qu'à ceux qui les suivent. */
  withDiscreet?: boolean
}) {
  const supabase = createPublicClient()
  // Le mois commence deux fois : à Séoul pour une date sans heure, chez le visiteur pour le
  // reste. Et un concert commencé le 31 joue encore le 1er.
  const ranges = [timeZone, 'Asia/Seoul'].map((zone) => getMonthRangeInZone(year, month, zone))
  const [start] = ranges.map(({ startISO }) => startISO).sort()
  const end = ranges
    .map(({ endISO }) => endISO)
    .sort()
    .at(-1)!
  const data = await fetchAllRows((from, to) => {
    const query = supabase
      .from('events')
      .select(EVENT_SELECT)
      .eq('hidden', false)
      .or(`start_at.gte.${start},and(type.eq.concert,end_at.gte.${start})`)
      .lt('start_at', end)
      .or(isMainOrNonMv)
      .order('start_at')
      .order('id')
    if (!withDiscreet) query.eq('groups.discreet', false)
    if (types && types.length > 0) query.in('type', types as EventType[])
    return query.range(from, to)
  })
  const prefix = `${year}-${String(month).padStart(2, '0')}-`
  return data.filter((event) => eventDays(event, timeZone).some((day) => day.startsWith(prefix)))
}

/** Combien de dates à venir par artiste : toutes celles du calendrier, concerts compris. */
export async function getUpcomingEventCountsByGroup(
  groupIds: string[],
): Promise<Map<string, number>> {
  if (groupIds.length === 0) return new Map()
  const [supabase, timeZone] = await Promise.all([createClient(), getViewerTimeZone()])
  const { data, error } = await supabase
    .from('events')
    .select('group_id, type, status, start_at')
    .in('group_id', groupIds)
    .or(aheadClause())
    .or(isMainOrNonMv)
    .eq('hidden', false)
  if (error) throw error
  const counts = new Map<string, number>()
  for (const row of data) {
    if (!isAhead(row, timeZone)) continue
    counts.set(row.group_id, (counts.get(row.group_id) ?? 0) + 1)
  }
  return counts
}

const MV_SELECT =
  'id, slug, title, singers, type, start_at, source_url, image_url, mv_kind, groups!inner(slug, artist_slug, name, color_hex, image_url)'

/**
 * Tous les MVs d'un groupe (passés inclus), pour la section « MVs » de sa page :
 * une chanson, une vignette. Les autres versions vivent sur la page du clip
 * (`getOtherVersions`), les chansons sans clip dans `getVideosWithoutMv`.
 *
 * `total` à part de `rows` pour la même raison que `getGroupStages` : le
 * titre affiche « Music videos (N) » et 3 groupes dépassent déjà la limite de
 * 48 (57 au maximum) — ils annonçaient donc 48, le plafond.
 */
export async function getGroupMvs(groupId: string, limit = 48) {
  const supabase = await createClient()
  const { data, error, count } = await supabase
    .from('events')
    .select(MV_SELECT, { count: 'exact' })
    // Par son identifiant : par son adresse, la base relisait les 6 000 clips du site.
    .eq('group_id', groupId)
    .eq('type', 'mv')
    .eq('mv_kind', 'main')
    .eq('hidden', false)
    .lte('start_at', new Date().toISOString())
    .order('start_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  const rows = data ?? []
  return { rows, total: count ?? rows.length }
}

/**
 * Les clips d'une sous-unité rangés chez son groupe : le robot a noté qu'elle les signe. Celles qui
 * ont leur propre calendrier, comme MISAMO, se retrouvent à leur nom dans le titre.
 */
export async function getUnitMvs(mainGroupId: string, unit: Unit & { part_of: string | null }) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('events')
    .select(MV_SELECT)
    .eq('group_id', mainGroupId)
    .eq('type', 'mv')
    .eq('mv_kind', 'main')
    .eq('hidden', false)
    .lte('start_at', new Date().toISOString())
  if (error) throw error
  return data.filter(({ title, singers }) =>
    unit.part_of ? singers === unit.name : matchesGroup(title, unit.name, unit.name_aliases),
  )
}

/**
 * Performance / Special Videos d'un groupe dont la chanson n'a jamais eu de MV :
 * une seule par chanson, la première sortie. Les autres sont sur sa page.
 */
export async function getVideosWithoutMv(groupId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('events')
    .select(MV_SELECT)
    .eq('group_id', groupId)
    .eq('type', 'mv')
    .in('mv_kind', ['main', 'performance'])
    .eq('hidden', false)
    .order('start_at', { ascending: false })
  if (error) throw error
  const songOf = (v: { title: string; groups: { name: string } }) =>
    songTitleKey(v.title, v.groups.name)
  const songsWithMv = new Set(data.filter((v) => v.mv_kind === 'main').map(songOf))
  const alone = data.filter(
    (v) => v.mv_kind === 'performance' && v.slug && !songsWithMv.has(songOf(v)),
  )
  // Triées de la plus récente à la plus ancienne : la dernière gardée est la première sortie.
  const firstOf = new Map(alone.map((v) => [songOf(v) || v.id, v.id]))
  return alone.filter((v) => firstOf.get(songOf(v) || v.id) === v.id)
}

/**
 * Les autres vidéos d'une chanson (performance, remix, version japonaise), et son
 * clip principal quand on regarde l'une d'elles. Le rapprochement se fait par le
 * titre : la base ne relie pas les versions entre elles.
 */
export async function getOtherVersions(mv: {
  id: string
  group_id: string
  title: string
  groupName: string
}) {
  const song = songTitleKey(mv.title, mv.groupName)
  if (!song) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('events')
    .select(MV_SELECT)
    .eq('group_id', mv.group_id)
    .eq('type', 'mv')
    .in('mv_kind', ['main', 'performance', 'other_version'])
    .eq('hidden', false)
    .neq('id', mv.id)
    .order('start_at', { ascending: true })
  if (error) throw error
  return (data ?? []).filter((v) => v.slug && songTitleKey(v.title, mv.groupName) === song)
}

export const STAGE_SELECT =
  `id, title, stage_title, start_at, episode_number, image_url, ${STAGE_VIDEO}` as const

/**
 * Passages music-show PASSÉS d'un groupe.
 *
 * Ces lignes existaient sans surface (2026-08-21) : la page groupe n'affichait
 * que les events à VENIR, donc les scènes liées n'étaient atteignables que par
 * le calendrier, à la bonne date.
 *
 * Deux corrections le 2026-08-22, après un « 13 passages dans le rail, 11 sur
 * la page » relevé par Rudy sur Kiss of Life :
 *
 * - **plus de filtre `stage_url`.** Il masquait les passages dont le diffuseur
 *   n'a pas encore posté la vidéo — 69 sur 713 — c'est-à-dire justement les
 *   plus récents, ceux qu'on vient chercher. Le passage a eu lieu : la page le
 *   dit, et la vignette renvoie vers l'épisode en attendant la vidéo.
 * - **`total` séparé de `rows`.** Les pages affichaient `rows.length` comme
 *   compteur, or `rows` est plafonné : 13 groupes dépassaient la limite et
 *   annonçaient donc le plafond au lieu de leur total.
 *
 * Troisième correction, 2026-08-25 : **exclusion des `unconfirmed`.** Retirer
 * le filtre `stage_url` avait la bonne raison ci-dessus, mais il laissait aussi
 * passer les passages ANNONCÉS QUI N'ONT JAMAIS EU LIEU — `/groups/kissoflife`
 * liait 4 fois vers M Countdown du 13/08, un épisode spécial où 9 des 10
 * groupes annoncés ne sont pas passés. C'est ici que le mensonge coûte le plus
 * cher : un fan lit « ce groupe est passé à cette date ». `lineup_state` permet
 * de garder le gain de 2026-08-22 sans garder les fantômes — un passage récent
 * dont la vidéo n'est pas encore postée reste `announced` ou `aired`, donc
 * visible ; seul `unconfirmed`, prouvé par un épisode bien moissonné, sort.
 * NULL (non évalué) reste affiché : on ne masque que ce qu'on a vérifié.
 */
export async function getGroupStages(
  groupId: string,
  { limit = 24, unit }: { limit?: number; unit?: Unit } = {},
) {
  const supabase = await createClient()
  const country = await visitorCountry()
  const { data, error, count } = await supabase
    .from('events')
    .select(STAGE_SELECT, { count: 'exact' })
    .eq('group_id', groupId)
    .eq('type', 'music_show')
    .eq('hidden', false)
    // `or` plutôt que `neq` : `neq` exclut les NULL en SQL, ce qui masquerait
    // les 775 passages pas encore évalués (cf. mémoire « NOT ILIKE exclut NULL »).
    .or('lineup_state.is.null,lineup_state.neq.unconfirmed')
    .lt('start_at', new Date().toISOString())
    .order('start_at', { ascending: false })
    .limit(unit ? 1000 : limit)
  if (error) throw error
  const own = unit
    ? data.filter((stage) => isByUnit({ ...stage, type: 'music_show', groups: null }, unit))
    : data
  const rows = stagesIn(own.slice(0, limit), country)
  return { rows, total: unit ? own.length : (count ?? rows.length) }
}

export type GroupStage = Awaited<ReturnType<typeof getGroupStages>>['rows'][number]

const DAY_MS = 86_400_000
const daysFrom = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * DAY_MS).toISOString()

/** Les scènes de la promotion d'un clip : celles du mois qui suit, à regarder. */
export async function getStagesAfterRelease(groupId: string, releasedAt: string, limit = 8) {
  const supabase = createPublicClient()
  const { data, error } = await supabase
    .from('events')
    .select(STAGE_SELECT)
    .eq('group_id', groupId)
    .eq('type', 'music_show')
    .eq('hidden', false)
    .not('stage_url', 'is', null)
    // Deux jours avant : certains groupes chantent le titre la veille du clip.
    .gte('start_at', daysFrom(releasedAt, -2))
    .lt('start_at', daysFrom(releasedAt, 30))
    .order('start_at', { ascending: true })
    .limit(limit)
  if (error) throw error
  return stagesIn(data ?? [], await visitorCountry())
}

/** Au-delà, « sorti au même moment » serait faux. */
const SAME_TIME_DAYS = 60

/**
 * Clips d'autres groupes sortis au même moment, les plus proches d'abord, un par
 * groupe. Le catalogue est moins dense avant 2020 : on élargit autour de la date
 * plutôt que de fixer une semaine qui serait souvent vide.
 */
export async function getMvsReleasedAround(
  mv: { group_id: string; start_at: string },
  limit = 4,
): Promise<MvEvent[]> {
  const supabase = createPublicClient()
  const others = () =>
    supabase
      .from('events')
      .select(MV_SELECT)
      .eq('type', 'mv')
      .eq('mv_kind', 'main')
      .eq('hidden', false)
      .eq('groups.discreet', false)
      .neq('group_id', mv.group_id)
      .limit(limit * 3)
  const [before, after] = await Promise.all([
    others()
      .lte('start_at', mv.start_at)
      .gte('start_at', daysFrom(mv.start_at, -SAME_TIME_DAYS))
      .order('start_at', { ascending: false }),
    others()
      .gt('start_at', mv.start_at)
      .lte('start_at', daysFrom(mv.start_at, SAME_TIME_DAYS))
      .order('start_at', { ascending: true }),
  ])
  if (before.error) throw before.error
  if (after.error) throw after.error
  return pickNearest([...before.data, ...after.data], mv.start_at, limit)
}

/**
 * Les clips d'une personne au sein de son groupe : ceux que le robot lui a
 * attribués, et ceux dont le crédit la nomme (cf. `isOwnClip`).
 */
export async function getMemberMvs(
  member: { id: string; stage_name: string },
  groupId: string,
  limit = 24,
) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('events')
    .select(`${MV_SELECT}, member_id`)
    .eq('group_id', groupId)
    .eq('type', 'mv')
    .in('mv_kind', ['main', 'member', 'performance'])
    .eq('hidden', false)
    .order('start_at', { ascending: false })
  if (error) throw error
  return data
    .filter((mv) => mv.member_id === member.id || isOwnClip(mv.title, member.stage_name))
    .slice(0, limit)
}

/** Les sorties qu'un membre signe, rangées chez son groupe tant qu'il n'a pas sa page. */
export async function getSoloReleases(
  member: { stage_name: string; other_names: string[] | null },
  group: { id: string; name: string; artist_slug: string | null },
) {
  const { data, error } = await createPublicClient()
    .from('events')
    .select('id, slug, type, title, start_at, status, release_pages(kind)')
    .eq('group_id', group.id)
    .eq('type', 'release')
    .eq('hidden', false)
    .not('slug', 'is', null)
    .order('start_at', { ascending: false })
  if (error) throw error
  const names = [member.stage_name, ...(member.other_names ?? [])]
  return data.filter(({ title }) => isSungBy(names, title, group))
}

/**
 * Liste globale des MVs (main only), optionnellement restreinte à un set de
 * groupes (utilisé pour la section "From your groups" sur /mvs).
 */
export async function getAllMvs(options: { groupIds?: string[]; limit?: number } = {}) {
  const { groupIds, limit = 100 } = options
  const supabase = await createClient()
  let query = supabase
    .from('events')
    .select(MV_SELECT)
    .eq('type', 'mv')
    .eq('mv_kind', 'main')
    .eq('hidden', false)
    // Une première programmée est « à venir », pas « vient de sortir ».
    .lte('start_at', new Date().toISOString())
    .order('start_at', { ascending: false })
    .limit(limit)
  query =
    groupIds && groupIds.length > 0
      ? query.in('group_id', groupIds)
      : query.eq('groups.discreet', false)
  const { data, error } = await query
  if (error) throw error
  return data ?? []
}

/**
 * Page de MVs pour la grille « Latest drops », curseur en main.
 *
 * `/mvs` servait 31 clips sur les 3 173 du catalogue, sans aucun moyen d'aller
 * plus loin. Pagination par CURSEUR COMPOSITE `(start_at, id)` et pas par
 * offset : 27 valeurs de `start_at` sont en doublon en base, un curseur sur la
 * seule date sauterait des lignes ou en répéterait. Pas de `?page=` non plus —
 * R5 a démonté les pills `<Link>` parce que chaque clic re-rendait la page.
 */
export interface MvCursor {
  startAt: string
  id: string
}

function encodeMvCursor(c: MvCursor): string {
  return `${c.startAt}|${c.id}`
}

export function decodeMvCursor(raw: string): MvCursor | null {
  const at = raw.indexOf('|')
  if (at <= 0) return null
  const startAt = raw.slice(0, at)
  const id = raw.slice(at + 1)
  // Format strict : ces valeurs partent dans un filtre PostgREST.
  if (!/^[\d:.TZ+-]{10,40}$/.test(startAt)) return null
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  return { startAt, id }
}

export async function getMvsPage(options: { cursor?: MvCursor | null; limit?: number } = {}) {
  const { cursor, limit = 30 } = options
  const supabase = await createClient()
  let query = supabase
    .from('events')
    .select(MV_SELECT)
    .eq('type', 'mv')
    .eq('mv_kind', 'main')
    .eq('hidden', false)
    .eq('groups.discreet', false)
    .lte('start_at', new Date().toISOString())
    .order('start_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit)
  if (cursor) {
    // `start_at < X OR (start_at = X AND id < Y)` — la clause keyset. Ni la
    // date ISO ni l'UUID ne contiennent de virgule, qui casserait le `.or()`.
    query = query.or(
      `start_at.lt.${cursor.startAt},and(start_at.eq.${cursor.startAt},id.lt.${cursor.id})`,
    )
  }
  const { data, error } = await query
  if (error) throw error
  const rows = data ?? []
  const last = rows[rows.length - 1]
  return {
    rows,
    // Curseur nul dès qu'une page est incomplète : c'était la dernière.
    nextCursor:
      rows.length === limit && last
        ? encodeMvCursor({ startAt: last.start_at, id: last.id })
        : null,
  }
}

/**
 * Dernière victoire en music show d'un groupe — source Wikipedia, écrite par
 * `applyEpisodeAuthority` dans `show_episodes`.
 *
 * On rend la DERNIÈRE, jamais un cumul : notre base ne couvre que quelques
 * mois de passages, un total calculé chez nous serait faux tout en ayant l'air
 * sourcé. Le rang (« 16th win ») vient de Wikipedia, qui compte depuis les
 * débuts du groupe.
 */
export async function getLatestShowWin(groupId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('show_episodes')
    .select('show_title, kst_day, episode_number, winner_song, winner_nth')
    .eq('winner_group_id', groupId)
    .order('kst_day', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return data
}

/**
 * Vainqueurs des music shows sur les `days` derniers jours.
 *
 * La donnée existe depuis le 2026-08-23 mais n'a AUCUNE vue d'ensemble : le
 * vainqueur se lit sur la page d'un épisode ou sur la page d'un groupe, jamais
 * « qui a gagné cette semaine ». C'est pourtant la question que le fandom pose
 * chaque week-end — 6 lignes par semaine, une par show, mesuré.
 */
export async function getRecentShowWins(days = 7, limit = 6) {
  // `kst_day` est un jour civil KST : le comparer à une date UTC décalait la
  // fenêtre de 8 ou 9 jours selon l'heure, JAMAIS 7. Conséquence visible : un
  // show préempté (결방, fréquent) faisait remonter son vainqueur de la semaine
  // PRÉCÉDENTE sous un titre affirmant « this week ».
  return showWinsUntil(kstDayKey(new Date().toISOString()), days, limit)
}

const showWinsUntil = sharedCache(
  async (today: string, days: number, limit: number) => {
    const since = new Date(Date.parse(`${today}T00:00:00Z`) - (days - 1) * 86_400_000)
      .toISOString()
      .slice(0, 10)
    const { data, error } = await createPublicClient()
      .from('show_episodes')
      .select(
        'show_title, kst_day, episode_number, winner_name, winner_song, winner_nth, groups(slug, name, image_url)',
      )
      .not('winner_name', 'is', null)
      .gte('kst_day', since)
      // Borne haute : la base porte déjà des épisodes à `kst_day` futur (lineups
      // scrapés en avance). Le jour où l'un d'eux reçoit un vainqueur, il
      // prendrait la tête du tri et s'afficherait comme vainqueur « this week ».
      .lte('kst_day', today)
      .order('kst_day', { ascending: false })
      // Marge : la fenêtre inclut ses deux bornes, un show peut donc y avoir
      // deux épisodes. On récupère large et on déduplique juste après.
      .limit(limit * 3)
    if (error) throw error
    // UNE ligne par show, la plus récente. Sans ça la liste affichait deux fois
    // Inkigayo (dimanche J et dimanche J-7) pendant qu'un autre show manquait —
    // « qui a gagné cette semaine » doit répondre show par show.
    const perShow = new Map<string, (typeof data)[number]>()
    for (const row of data) {
      if (!perShow.has(row.show_title)) perShow.set(row.show_title, row)
    }
    return [...perShow.values()].slice(0, limit)
  },
  ['show-wins-until'],
  { revalidate: 3600, tags: ['events', 'groups'] },
)

/**
 * « Il y a N ans, jour pour jour » — MVs sortis ce même jour civil KST lors
 * d'une année précédente.
 *
 * Un catalogue de 3 173 clips ne sert que le récent : rien ne fait remonter
 * l'archive. 9,7 clips partagent le jour civil du jour en moyenne — le tri par
 * ancienneté décroissante met « il y a 10 ans » devant, la formulation qui
 * frappe. C'est la seule mécanique du produit qui donne une raison de revenir
 * un jour où il ne sort rien.
 */
const ON_THIS_DAY_YEARS = 12

export async function getOnThisDayMvs(limit = 4) {
  // Le jour civil KST, pas UTC : une sortie du 1er à 00:00 KST est le 31 en UTC.
  return mvsOnThisDay(kstDayKey(new Date().toISOString()), limit)
}

/** Douze lectures, les mêmes pour tous : une fois par jour suffit, ou après un robot. */
const mvsOnThisDay = sharedCache(
  async (today: string, limit: number) => {
    const supabase = createPublicClient()
    const [year, month, day] = today.split('-').map(Number)

    // Une requête par année plutôt qu'un filtre sur mois/jour : PostgREST ne sait
    // pas exprimer `extract(...)`, et une RPC pour quatre lignes serait une
    // migration de trop. Les fenêtres sont d'un jour, l'index sur start_at joue.
    //
    // TOUTES les années EN PARALLÈLE, et on ne tranche qu'après. Une sortie
    // anticipée sur un compteur cumulé — la première version — affamait les
    // années les PLUS ANCIENNES, exactement celles que le bloc existe pour
    // montrer : en descendant depuis l'année récente, elle s'arrêtait avant
    // d'avoir interrogé 2016 un 1er novembre, alors que quatre clips y dorment.
    // Le tri final prétendait alors rendre les plus anciens d'un ensemble
    // incomplet. Trois jours de l'année étaient déjà touchés, et ce nombre
    // grossit à chaque scrape.
    const years = Array.from({ length: ON_THIS_DAY_YEARS }, (_, i) => year - 1 - i)
    const batches = await Promise.all(
      years.map(async (y) => {
        // Le 29 février n'existe pas les années non bissextiles : `Date.UTC`
        // déborderait silencieusement sur le 1er mars et rendrait les clips du
        // mauvais jour. On saute l'année plutôt que de mentir.
        const probe = new Date(Date.UTC(y, month - 1, day))
        if (probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return []
        const from = new Date(Date.UTC(y, month - 1, day, 0, 0) - 9 * 3_600_000).toISOString()
        const to = new Date(Date.UTC(y, month - 1, day, 24, 0) - 9 * 3_600_000).toISOString()
        const { data, error } = await supabase
          .from('events')
          .select(MV_SELECT)
          .eq('type', 'mv')
          .eq('mv_kind', 'main')
          .eq('hidden', false)
          .eq('groups.discreet', false)
          .gte('start_at', from)
          .lt('start_at', to)
          .order('start_at', { ascending: false })
          .limit(3)
        // Une erreur avalée ici ferait disparaître une année en silence — le
        // même défaut que l'early-exit, en moins visible encore.
        if (error) throw error
        return data
      }),
    )
    // Le plus ancien d'abord : « 10 ans » porte plus que « 1 an ». `year` sert
    // aussi au libellé côté composant : il est rendu ici pour que l'affichage
    // n'ait pas à le recalculer (en UTC, il se trompait 9 h par an).
    const rows = batches.flat().sort((a, b) => a.start_at.localeCompare(b.start_at))
    return { rows: rows.slice(0, limit), referenceYear: year }
  },
  ['mvs-on-this-day'],
  { revalidate: 86_400, tags: ['events', 'groups'] },
)

/** Nombre total d'events suivis (proof bar de la landing). Head-only. */
export const getEventsCount = sharedCache(
  async (): Promise<number> => {
    const { count } = await createPublicClient()
      .from('events')
      .select('id', { count: 'exact', head: true })
      .eq('hidden', false)
    return count ?? 0
  },
  ['events-count'],
  { revalidate: 3600, tags: ['events'] },
)

export interface NextEvent {
  type: EventType
  status: Database['public']['Enums']['event_status']
  start_at: string
  title: string
}

/**
 * Prochain event (futur) de chaque groupe — la ligne sous le nom, dans les tuiles
 * de /groups. Identique pour tous les visiteurs, donc en cache. Client anon (unstable_cache
 * interdit cookies) ; retour en paires (une Map ne survit pas à la
 * sérialisation JSON du cache), reconstruite au retour. Tag `events` revalidé
 * en fin de cron scraping (logScrapeRun) ; le `now` figé entre deux
 * régénérations (≤ 15 min) ne décale que la ligne statut des tuiles.
 */
const getNextEventPairsCached = sharedCache(
  async (): Promise<[string, NextEvent][]> => {
    const supabase = createPublicClient()
    const { data, error } = await supabase
      .from('events')
      .select('group_id, type, status, start_at, title')
      .eq('hidden', false)
      // Sinon un groupe en tournée afficherait « Concert » au lieu de son comeback.
      .neq('type', 'concert')
      .or(aheadClause())
      .or(isMainOrNonMv)
      .order('start_at', { ascending: true })
    if (error) throw error
    const out = new Map<string, NextEvent>()
    for (const { group_id, ...next } of data) {
      // Une réponse pour tous : le jour se compte à Séoul.
      if (out.has(group_id) || !isAhead(next, 'Asia/Seoul')) continue
      out.set(group_id, next)
    }
    return [...out]
  },
  ['next-event-of-each-group'],
  { revalidate: 900, tags: ['events'] },
)

export async function getNextEventForAllGroupsCached(): Promise<Map<string, NextEvent>> {
  return new Map(await getNextEventPairsCached())
}

/** Nombre d'artistes annoncés par épisode à venir : « M Countdown|2027-01-07 » → 18. */
export async function getUpcomingLineupSizes(): Promise<Map<string, number>> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('events')
    .select('title, start_at')
    .eq('type', 'music_show')
    .eq('hidden', false)
    .gte('start_at', kstDayBounds(new Date().toISOString()).from)
  if (error) throw error
  const sizes = new Map<string, number>()
  for (const { title, start_at } of data) {
    const key = `${title}|${kstDayKey(start_at)}`
    sizes.set(key, (sizes.get(key) ?? 0) + 1)
  }
  return sizes
}

const getSpotlightPairsCached = sharedCache(
  async (): Promise<[string, SpotlightRelease][]> => {
    const now = Date.now()
    const nowIso = new Date(now).toISOString()
    const { data, error } = await createPublicClient()
      .from('events')
      .select('group_id, type, title, start_at, groups!inner(discreet)')
      .in('type', ['mv', 'release'])
      .eq('hidden', false)
      .eq('groups.discreet', false)
      .or(isMainOrNonMv)
      .neq('status', 'cancelled')
      .gte('start_at', new Date(now - SPOTLIGHT_PAST_DAYS * 86_400_000).toISOString())
      .lte('start_at', new Date(now + SPOTLIGHT_NEXT_DAYS * 86_400_000).toISOString())
      .order('start_at', { ascending: true })
    if (error) throw error
    const out = new Map<string, SpotlightRelease>()
    for (const { group_id, type, title, start_at } of data) {
      const known = group_id && out.get(group_id)
      // La prochaine sortie s'il y en a une, sinon la plus récente.
      if (group_id && (!known || known.start_at < nowIso))
        out.set(group_id, { type, title, start_at })
    }
    return [...out]
  },
  ['spotlight-releases-titled'],
  { revalidate: 900, tags: ['events'] },
)

/** La sortie du moment de chaque groupe qui en a une (cf. `lib/groups/spotlight`). */
export async function getSpotlightReleases(): Promise<Map<string, SpotlightRelease>> {
  return new Map(await getSpotlightPairsCached())
}

/**
 * Events FUTURS fraîchement détectés par les scrapers (« Just announced »,
 * rail /calendar) : l'ordre est la date d'INSERTION (created_at), pas la date de l'event — le bloc « fraîcheur »
 * qui donne une raison de revenir. Cached anon (public, tag events).
 */
export const getRecentlyAddedEvents = sharedCache(
  async (limit = 8) => {
    const supabase = createPublicClient()
    const { data, error } = await supabase
      .from('events')
      .select(`${EVENT_SELECT}, created_at`)
      // mv/release seulement : les épisodes music-show arrivent par lot
      // quotidien (bruit), les anniversaires ne sont pas des annonces.
      .in('type', ['mv', 'release'])
      .eq('hidden', false)
      .eq('groups.discreet', false)
      .gte('start_at', new Date().toISOString())
      .or(isMainOrNonMv)
      .order('created_at', { ascending: false })
      .limit(limit)
    if (error) throw error
    return data ?? []
  },
  ['recently-added-events'],
  { revalidate: 900, tags: ['events'] },
)

/**
 * Date de la DERNIÈRE sortie (mv/release) par groupe, toutes périodes — base du
 * statut d'activité (actif / en pause / dormant, cf. lib/groups/activity.ts).
 * Cached anon : identique pour tous les viewers, tag `events`.
 */
const getLastReleasePairsCached = sharedCache(
  async (): Promise<[string, string][]> => {
    const supabase = createPublicClient()
    const out = new Map<string, string>()
    // Paginé : le catalogue dépasse largement le plafond PostgREST de 1000.
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase
        .from('events')
        .select('group_id, start_at')
        .in('type', ['mv', 'release'])
        .eq('hidden', false)
        // Même prédicat de visibilité que partout ailleurs (§8 SCRAPING.md) :
        // sans lui, une version `other_version` — invisible sur toute autre
        // surface — passait pour la dernière sortie du groupe et le faisait
        // paraître actif. Candy Shop était crédité d'une sortie de mars 2026
        // que personne ne peut voir, au lieu d'un badge « En pause ».
        .or(isMainOrNonMv)
        .lte('start_at', new Date().toISOString())
        .order('start_at', { ascending: false })
        .range(from, from + 999)
      if (error) break
      for (const e of data ?? []) {
        if (e.group_id && !out.has(e.group_id)) out.set(e.group_id, e.start_at)
      }
      if (!data || data.length < 1000) break
    }
    return [...out]
  },
  ['last-release-by-group'],
  { revalidate: 3600, tags: ['events'] },
)

/**
 * Dernière sortie visible d'UN groupe — pour la page groupe.
 *
 * `getLastReleaseByGroupCached` construit la Map des 262 groupes en paginant
 * les 3 139 lignes mv/release : 4 allers-retours PostgREST séquentiels, pour
 * une page qui lit UNE entrée. Correct pour /groups (qui les lit toutes),
 * absurde ici — et à froid c'est du TTFB en plus sur une page détail.
 *
 * Même prédicat de visibilité que la Map, sinon la page et le badge
 * d'activité de /groups se contrediraient.
 */
export async function getLastReleaseForGroup(groupId: string): Promise<string | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('events')
    .select('start_at')
    .eq('group_id', groupId)
    .in('type', ['mv', 'release'])
    .eq('hidden', false)
    .or(isMainOrNonMv)
    .lte('start_at', new Date().toISOString())
    .order('start_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return data?.start_at ?? null
}

export async function getLastReleaseByGroupCached(): Promise<Map<string, string>> {
  return new Map(await getLastReleasePairsCached())
}

export type UpcomingEvent = Awaited<ReturnType<typeof getUpcomingEvents>>[number]
export type MvEvent = Awaited<ReturnType<typeof getGroupMvs>>['rows'][number]

/** MVs likés par un user (table mv_like), du plus récent au plus ancien. */
export async function getLikedMvs(userId: string, limit = 30): Promise<MvEvent[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('mv_like')
    .select(`created_at, event:events!inner(${MV_SELECT})`)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data ?? []).map((r) => (r as unknown as { event: MvEvent }).event)
}

/**
 * Entités les plus récemment commentées (format "forum-like"), triées par
 * date du dernier commentaire, avec le nombre de commentaires. Agrégation JS
 * bornée (fenêtre des 300 derniers commentaires) — suffisant pour une sidebar et
 * évite un RPC dédié. Les commentaires vivent sur les pages MV → liens internes.
 */
export async function getRecentlyCommentedEvents(limit = 12) {
  if (!COMMUNITY_OPEN) return []
  const supabase = await createClient()
  const { data: recent, error } = await supabase
    .from('comments')
    .select('event_id, created_at')
    // Les commentaires d'ÉPISODE (episode_id) ont event_id null — la
    // sidebar Recent discussions reste orientée MV/events.
    .not('event_id', 'is', null)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(300)
  if (error) throw error

  // Ordre desc déjà appliqué → la 1re occurrence d'un event = son dernier commentaire.
  const lastByEvent = new Map<string, string>()
  for (const c of recent ?? []) {
    if (c.event_id && !lastByEvent.has(c.event_id)) lastByEvent.set(c.event_id, c.created_at)
  }
  const ids = [...lastByEvent.keys()].slice(0, limit)
  if (ids.length === 0) return []

  const [eventsRes, countsRes] = await Promise.all([
    supabase
      .from('events')
      .select('id, slug, title, type, image_url, source_url, groups!inner(slug, artist_slug, name)')
      .in('id', ids)
      .eq('hidden', false),
    supabase.from('comments').select('event_id').is('deleted_at', null).in('event_id', ids),
  ])
  const countByEvent = new Map<string, number>()
  for (const r of countsRes.data ?? []) {
    if (r.event_id) countByEvent.set(r.event_id, (countByEvent.get(r.event_id) ?? 0) + 1)
  }
  const eventById = new Map((eventsRes.data ?? []).map((e) => [e.id, e]))

  return ids.flatMap((id) => {
    const e = eventById.get(id)
    if (!e) return []
    return [{ ...e, commentCount: countByEvent.get(id) ?? 0, lastCommentAt: lastByEvent.get(id)! }]
  })
}

export type CommentedEvent = Awaited<ReturnType<typeof getRecentlyCommentedEvents>>[number]
