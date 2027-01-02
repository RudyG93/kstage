/**
 * Reconstruction des épisodes music-show À PARTIR DE CE QUI A ÉTÉ DIFFUSÉ
 * — pendant « aval » de `mv-recovery` pour les MV.
 *
 * Le pipeline historique part d'un lineup PRÉVISIONNEL (carrd fan, boards
 * broadcaster) capté dans une fenêtre étroite : ce qui est raté est perdu,
 * ce qui change n'est jamais repris. Ici on part de la seule source qui ne
 * ment pas — la vidéo postée par le diffuseur — et on l'utilise pour :
 *   1. créer l'ÉPISODE manquant (régularité) ;
 *   2. renseigner son NUMÉRO quand le diffuseur l'annonce (Mnet, Show Champion) ;
 *   3. créer les PASSAGES absents du lineup prévisionnel ;
 *   4. poser `stage_url` dans la foulée, sans dépendre de la date de publication.
 *
 * Garde-fous (rien n'est deviné) :
 *   — une vidéo ne compte que si son titre porte le marqueur du show ET une
 *     date de diffusion explicite tombant le bon jour de la semaine ;
 *   — le nom d'artiste est matché par MOTS ENTIERS (`mentionsArtist`) : une
 *     inclusion de sous-chaîne inventerait des passages (« LIVE » → IVE) ;
 *   — un nom qui désigne plusieurs groupes du roster est ignoré, pas arbitré ;
 *   — les segments MC / teasers / compilations ne prouvent pas un passage.
 */

import {
  fetchUploadsPage,
  fetchVideoDetails,
  resolveChannel,
  type UploadItem,
  type VideoDetails,
} from '../youtube'
import { loadHomes } from '@/lib/members/homes'
import { namesSoloist, needleInTitle, normalize, tokenIndex, withoutSong } from '../group-match'
import { unitNamesOnAir } from '../sub-units'
import {
  MIN_STAGE_DURATION_SEC,
  STAGE_CHANNELS,
  STAGE_TITLE_MARKERS,
  stageScore,
} from './stage-links'
import { harvestEpisodes, type HarvestedEpisode } from './broadcast-harvest'
import { usualStartIso } from './slots'
import { SHOW_DESCRIPTORS, type ShowId } from './types'
import { SOURCE_URL } from './sources/live-show-updates'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'

/** Écritures où deux caractères portent assez d'information pour discriminer. */
const CJK_RE = /[\p{Script=Hangul}\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}]/u

/**
 * Contenus qui citent un artiste SANS qu'il soit passé sur scène : segment MC
 * (« [MC TALK] special MC xikers YUJUN » — les MC ne sont pas au programme),
 * annonces de lineup, teasers, compilations d'archives, bilans de l'année (« [BEST ROOKIE]
 * 에반(EVAN) - Death of Me | Show Champion »). Exclus de la preuve de passage ; le scoring de
 * `stage_url` les écarte déjà par ailleurs.
 */
const NOT_A_PERFORMANCE_RE =
  /^\[best\b|mc\s*석|mc\s*talk|스페셜\s*mc|special\s*mc|예고|티저|teaser|라인업|line\s?-?up|모음|\.zip\b|미리보기|엠카드림/i

export interface AiredScanOptions {
  shows?: readonly ShowId[]
  /** Pages d'uploads par chaîne (50/page). */
  maxPages?: number
  /** Jour KST le plus ancien traité. Défaut : J-28. */
  sinceKstDay?: string
  /** false = analyse seule, aucune écriture (revue avant application). */
  apply?: boolean
}

interface AiredShowStats {
  episodes: number
  episodesCreated: number
  numbersFilled: number
  eventsCreated: number
  stagesLinked: number
  /** Passages sans `stage_url` rencontrés, et ceux pour qui un candidat existe. */
  stagePending: number
  stageCandidates: number
  /** Passages en base qu'AUCUNE vidéo de l'épisode ne confirme. */
  unconfirmed: string[]
  /** Rows dont `lineup_state` a changé ce run (aired ou unconfirmed). */
  stateChanged: number
}

export interface AiredScanResult {
  units: number
  byShow: Record<string, AiredShowStats>
  episodesCreated: number
  numbersFilled: number
  eventsCreated: number
  stagesLinked: number
  numbersSynced: number
  created: string[]
  unconfirmed: string[]
  errors: string[]
}

export interface RosterIndex {
  /** Nom normalisé (groupe, alias, ou membre solo) → group_id, null si ambigu. */
  byNeedle: Map<string, string | null>
  nameById: Map<string, string>
  aliasesById: Map<string, readonly string[]>
  /** Les groupes de chaque soliste. */
  homes: Map<string, readonly string[]>
}

async function buildRosterIndex(supabase: ServiceClient): Promise<RosterIndex> {
  const unitNames = await unitNamesOnAir(supabase)
  const rows = await fetchAllRows((from, to) =>
    supabase
      .from('groups')
      .select('id, name, slug, name_aliases, is_solo')
      .is('part_of', null)
      .order('id')
      .range(from, to),
  )
  const groups = rows.map((group) => ({
    ...group,
    name_aliases: [...(group.name_aliases ?? []), ...(unitNames.get(group.id) ?? [])],
  }))

  const byNeedle = new Map<string, string | null>()
  const nameById = new Map<string, string>()
  const aliasesById = new Map<string, readonly string[]>()
  const add = (raw: string, groupId: string) => {
    const key = normalize(raw)
    // Longueur minimale dépendante de l'écriture : deux lettres latines ne
    // discriminent rien, deux syllabes hangul si (« 연준 » = YEONJUN, « 선미 »
    // = SUNMI). Le seuil unique à 3 les jetait toutes : TXT restait invisible
    // sur 7 épisodes où KBS/SBS titrent son slot solo « 연준 » (2026-08-21).
    if (key.length < (CJK_RE.test(key) ? 2 : 3)) return
    const cur = byNeedle.get(key)
    byNeedle.set(key, cur === undefined || cur === groupId ? groupId : null)
  }
  for (const g of groups) {
    nameById.set(g.id, g.name)
    aliasesById.set(g.id, g.name_aliases)
    add(g.name, g.id)
    add(g.slug, g.id)
    for (const a of g.name_aliases) add(a, g.id)
  }

  // PAS de noms de MEMBRES ici, contrairement au cron lineups. Là-bas l'entrée
  // est un nom d'artiste déjà isolé (« KIHYUN (MONSTA X) ») ; ici c'est un
  // titre de vidéo libre, où un prénom de scène capte n'importe quoi. Mesuré
  // sur The Show le 2026-08-21, tous des passages INVENTÉS :
  //   « fan » (membre de NouerA)  ← « [FAN PICK CAM 4K] … »
  //   « jin » (BTS)               ← « … 강우진 (KANG WOO JIN) … »
  //   « kim » (VVUP)              ← « ARTMS - Kim Lip … »
  //   « junmin » (xikers)         ← « WHIB 김준민(KIM JUNMIN) … »
  // Le nom du GROUPE figure de toute façon dans ces titres : l'index membres
  // n'apportait que de la redondance et ces quatre fabrications.
  const known = await loadHomes(supabase)
  const homes = new Map(groups.filter((g) => g.is_solo).map(({ id }) => [id, known.get(id) ?? []]))
  return { byNeedle, nameById, aliasesById, homes }
}

/** « ANIMAL - BOYNEXTDOOR | SBS 261004 방송 » : ici, la chanson est écrite avant l'artiste. */
const SONG_FIRST: ReadonlySet<ShowId> = new Set(['music-bank', 'inkigayo', 'the-show'])

/** L'étiquette de l'émission, devant le titre : « [SOLO HOT DEBUT] », « [FAN PICK CAM 4K] ». */
const LABEL_RE = /^(?:\s*\[[^\]]*\])+/

/**
 * Le titre sans la chanson, qui porte parfois le nom d'un autre : « ONEWE - 청천을 (… Dreamcatcher) »
 * comptait pour Dreamcatcher, et « XODIAC - After School » aurait compté pour After School. Ni
 * l'étiquette : « [HOT DEBUT] » aurait fait passer H.O.T. à chaque début (2027-01-02).
 */
export function creditOf(title: string, showId: ShowId): string {
  const bare = title.replace(LABEL_RE, '')
  const unquoted = withoutSong(bare)
  const parts = unquoted.split(/\s+[-–]\s+/)
  if (parts.length < 2) return unquoted
  if (!SONG_FIRST.has(showId)) return parts.slice(0, -1).join(' - ')
  // « EVNNE - LEE JEONGHYEON 'LOOK AT MA' » : la chanson était entre guillemets.
  return unquoted === bare ? parts.slice(1).join(' - ') : unquoted
}

/**
 * group_id des artistes cités par ce titre (mots entiers, sans ambiguïté). « NAYEON (나연(TWICE)) »
 * est le passage de Nayeon, pas de TWICE ; « HYUNJIN (Stray Kids) » n'est pas celle de Loossemble.
 */
export function groupsInTitle(title: string, roster: RosterIndex): string[] {
  const index = tokenIndex(title)
  const named = [...roster.byNeedle].filter(([needle]) => needleInTitle(needle, index))
  const groups = new Set<string>()
  const soloists = new Set<string>()
  for (const [needle, id] of named) {
    if (!id) continue
    const homes = roster.homes.get(id)
    const names = [roster.nameById.get(id) ?? '', ...(roster.aliasesById.get(id) ?? [])]
    // « SECRET NUMBER » n'est pas Secret, ni « SUPER JUNIOR-D&E » tout SUPER JUNIOR.
    const isCutShort = named.some(
      ([longer, other]) => other !== id && longer !== needle && longer.includes(needle),
    )
    if (!homes) {
      if (!isCutShort) groups.add(id)
    } else if (namesSoloist(title, names, homes)) soloists.add(id)
  }
  for (const id of soloists) {
    const homes = roster.homes.get(id)!
    const own = [...groups].filter((group) => homes.includes(roster.nameById.get(group) ?? ''))
    if (own.length > 0) for (const group of own) groups.delete(group)
    else if (homes.length > 0 && groups.size > 0) soloists.delete(id)
  }
  return [...groups, ...soloists]
}

const KST_DAY_MS = 86_400_000

/** A-t-on remonté la chaîne jusqu'avant le jour de diffusion ? */
export function isFullyRead(kstDay: string, oldestReadMs: number): boolean {
  return oldestReadMs < Date.parse(`${kstDay}T00:00:00+09:00`)
}

/**
 * Nouvel état d'un passage, ou `null` pour ne rien changer.
 *
 * Une preuve ne se perd pas : un passage qui a sa vidéo, ou déjà constaté, ne
 * redevient jamais « non confirmé ». Avant le 2026-12-24, un épisode qui sortait
 * de la fenêtre lue perdait ses vidéos une à une, et 258 passages bien réels
 * avaient disparu des pages (TWICE au Music Core du 28/11, avec sa vidéo).
 */
export function nextLineupState(p: {
  hasVideo: boolean
  current: string | null
  /** L'épisode a été lu en entier et compte assez de vidéos pour trancher. */
  conclusive: boolean
}): 'aired' | 'unconfirmed' | null {
  if (p.hasVideo) return 'aired'
  if (!p.conclusive || p.current === 'aired') return null
  return 'unconfirmed'
}

/** Au-delà, un diffuseur qui n'a rien posté ne postera plus rien. */
const SILENT_AFTER_DAYS = 3

/**
 * Épisodes sans AUCUNE vidéo de scène : un best of, fait d'archives (le bilan de l'année
 * de Music Core du 2026-12-19 annonçait 16 artistes). Personne n'y a chanté :
 * sans cette passe, leurs pages promettaient « Video soon ».
 */
async function markBestOfEpisodes(
  supabase: ServiceClient,
  p: {
    showTitle: string
    since: string
    daysWithVideos: ReadonlySet<string>
    oldestReadMs: number
    nowMs: number
    apply: boolean
    stats: AiredShowStats
  },
): Promise<void> {
  // Rien lu du tout : c'est la lecture qui a échoué, pas l'émission.
  if (p.daysWithVideos.size === 0) return
  const [{ data: episodes }, { data: offAir }] = await Promise.all([
    supabase
      .from('show_episodes')
      .select('id, kst_day')
      .eq('show_title', p.showTitle)
      .eq('best_of', false)
      .gte('kst_day', p.since)
      .lt('kst_day', kstToday(p.nowMs - SILENT_AFTER_DAYS * KST_DAY_MS)),
    supabase.from('show_preemptions').select('kst_day').eq('show_title', p.showTitle),
  ])
  const cancelled = new Set((offAir ?? []).map((o) => o.kst_day))
  for (const { id, kst_day } of episodes ?? []) {
    if (p.daysWithVideos.has(kst_day) || !isFullyRead(kst_day, p.oldestReadMs)) continue
    const { from, to } = dayBounds(kst_day)
    const { data: announced } = await supabase
      .from('events')
      .select('id, stage_url, lineup_state')
      .eq('type', 'music_show')
      .eq('title', p.showTitle)
      .gte('start_at', from)
      .lt('start_at', to)
      .throwOnError()
    // Un passage déjà prouvé par une autre voie : ce n'était pas un best of.
    if (announced.some((e) => e.stage_url || e.lineup_state === 'aired')) continue
    p.stats.stateChanged += announced.length
    if (!p.apply) continue
    if (!cancelled.has(kst_day))
      await supabase.from('show_episodes').update({ best_of: true }).eq('id', id)
    if (announced.length > 0)
      await supabase
        .from('events')
        .update({ lineup_state: 'unconfirmed' })
        .in(
          'id',
          announced.map((e) => e.id),
        )
  }
}

function kstToday(nowMs: number): string {
  return new Date(nowMs + 9 * 3600_000).toISOString().slice(0, 10)
}

function dayBounds(kstDay: string): { from: string; to: string } {
  const from = new Date(`${kstDay}T00:00:00+09:00`)
  return { from: from.toISOString(), to: new Date(from.getTime() + KST_DAY_MS).toISOString() }
}

/** ISO UTC du créneau habituel du show pour ce jour KST. */
function slotIso(showId: ShowId, kstDay: string): string {
  const [year, month, day] = kstDay.split('-').map(Number)
  return usualStartIso(showId, { year, month, day }) ?? `${kstDay}T00:00:00Z`
}

export async function scanAiredShows(
  supabase: ServiceClient,
  apiKey: string,
  opts: AiredScanOptions = {},
): Promise<AiredScanResult> {
  const nowMs = Date.now()
  const today = kstToday(nowMs)
  const since = opts.sinceKstDay ?? kstToday(nowMs - 28 * KST_DAY_MS)
  const maxPages = opts.maxPages ?? 4
  const apply = opts.apply ?? true
  const shows = opts.shows ?? SHOW_DESCRIPTORS.map((s) => s.id)

  const roster = await buildRosterIndex(supabase)
  const result: AiredScanResult = {
    units: 0,
    byShow: {},
    episodesCreated: 0,
    numbersFilled: 0,
    eventsCreated: 0,
    stagesLinked: 0,
    numbersSynced: 0,
    created: [],
    unconfirmed: [],
    errors: [],
  }

  for (const showId of shows) {
    const desc = SHOW_DESCRIPTORS.find((s) => s.id === showId)!
    const stats: AiredShowStats = {
      episodes: 0,
      episodesCreated: 0,
      numbersFilled: 0,
      stateChanged: 0,
      eventsCreated: 0,
      stagesLinked: 0,
      stagePending: 0,
      stageCandidates: 0,
      unconfirmed: [],
    }
    result.byShow[showId] = stats

    let uploads: UploadItem[]
    // Vidéo la plus ancienne lue : au-delà, on ne sait RIEN de l'épisode.
    let oldestReadMs = Infinity
    try {
      result.units++
      const channel = await resolveChannel(STAGE_CHANNELS[showId], apiKey)
      uploads = []
      let pageToken: string | undefined
      // Early-stop : inutile de descendre sous la borne (les vidéos sont
      // publiées APRÈS la diffusion, avec 3 jours de marge de sécurité).
      const floorMs = Date.parse(`${since}T00:00:00+09:00`) - 3 * KST_DAY_MS
      for (let page = 0; page < maxPages; page++) {
        result.units++
        const res = await fetchUploadsPage(channel.uploadsPlaylistId, apiKey, pageToken)
        uploads.push(...res.items)
        const last = res.items[res.items.length - 1]
        if (last) oldestReadMs = Date.parse(last.publishedAt)
        if (oldestReadMs < floorMs) break
        if (!res.nextPageToken) break
        pageToken = res.nextPageToken
      }
    } catch (e) {
      result.errors.push(`${showId}: ${e instanceof Error ? e.message : String(e)}`)
      continue
    }

    const episodes = harvestEpisodes(uploads, showId, STAGE_TITLE_MARKERS[showId]).filter(
      (ep) => ep.kstDay >= since && ep.kstDay <= today,
    )
    stats.episodes = episodes.length

    for (const ep of episodes) {
      await applyEpisode(supabase, apiKey, {
        showId,
        showTitle: desc.displayName,
        episode: ep,
        roster,
        fullyRead: isFullyRead(ep.kstDay, oldestReadMs),
        apply,
        stats,
        result,
      })
    }

    await markBestOfEpisodes(supabase, {
      showTitle: desc.displayName,
      since,
      daysWithVideos: new Set(
        episodes
          .filter(({ videos }) => videos.some(({ title }) => !NOT_A_PERFORMANCE_RE.test(title)))
          .map((ep) => ep.kstDay),
      ),
      oldestReadMs,
      nowMs,
      apply,
      stats,
    })

    result.episodesCreated += stats.episodesCreated
    result.numbersFilled += stats.numbersFilled
    result.eventsCreated += stats.eventsCreated
    result.stagesLinked += stats.stagesLinked
    result.unconfirmed.push(...stats.unconfirmed)
  }

  if (apply) result.numbersSynced = await syncEventEpisodeNumbers(supabase, since)

  return result
}

/**
 * Aligne `events.episode_number` sur `show_episodes` — seule autorité du numéro.
 *
 * Les deux étaient renseignés indépendamment, chacun à la merci de ce que la
 * source du jour portait : mesuré le 2026-08-21, Music Bank du 21/08 affichait
 * « #1304 » sur 5 tuiles et rien sur 2 autres, et The Show du 14/07 portait
 * DEUX numéros différents pour le même épisode. Le numéro est une propriété
 * de l'épisode, pas du passage : il se recopie, il ne se redécouvre pas.
 */
async function syncEventEpisodeNumbers(
  supabase: ServiceClient,
  sinceKstDay: string,
): Promise<number> {
  const { data: episodes } = await supabase
    .from('show_episodes')
    .select('show_title, kst_day, episode_number')
    .not('episode_number', 'is', null)
    .gte('kst_day', sinceKstDay)
  let synced = 0
  for (const ep of episodes ?? []) {
    const { from, to } = dayBounds(ep.kst_day)
    const { data: stale } = await supabase
      .from('events')
      .select('id')
      .eq('type', 'music_show')
      .eq('title', ep.show_title)
      .gte('start_at', from)
      .lt('start_at', to)
      .or(`episode_number.is.null,episode_number.neq.${ep.episode_number}`)
    if (!stale || stale.length === 0) continue
    const { error } = await supabase
      .from('events')
      .update({ episode_number: ep.episode_number })
      .in(
        'id',
        stale.map((r) => r.id),
      )
    if (!error) synced += stale.length
  }
  return synced
}

const PASSAGE =
  'id, group_id, stage_url, stage_alt_url, video_blocked_in, start_at, lineup_state' as const

const watchUrl = ({ videoId }: UploadItem) => `https://www.youtube.com/watch?v=${videoId}`

/**
 * Pur : les vidéos à poser sur un passage. La première des candidates, du mieux au pire ; et, si
 * elle est bloquée quelque part, la première qui s'y ouvre. `null` : rien de neuf.
 */
export function stageVideos(
  current: { stage_url: string | null; video_blocked_in: string[] | null },
  candidates: readonly UploadItem[],
  details: ReadonlyMap<string, Pick<VideoDetails, 'durationSec' | 'blockedIn'>>,
) {
  const playable = candidates.filter(
    ({ videoId }) => (details.get(videoId)?.durationSec ?? 0) >= MIN_STAGE_DURATION_SEC,
  )
  const blockedIn = ({ videoId }: UploadItem) => details.get(videoId)?.blockedIn ?? []
  const main = current.stage_url ? undefined : playable[0]
  const blocked = main ? blockedIn(main) : (current.video_blocked_in ?? [])
  const alt =
    blocked.length > 0
      ? playable.find((video) => !blockedIn(video).some((country) => blocked.includes(country)))
      : undefined
  if (!main && !alt) return null
  return {
    ...(main && {
      stage_url: watchUrl(main),
      image_url: main.thumbnailUrl,
      video_blocked_in: blocked,
    }),
    ...(alt && { stage_alt_url: watchUrl(alt) }),
  }
}

async function applyEpisode(
  supabase: ServiceClient,
  apiKey: string,
  ctx: {
    showId: ShowId
    showTitle: string
    episode: HarvestedEpisode
    roster: RosterIndex
    /** Toutes les vidéos de l'épisode ont été lues, pas seulement les dernières. */
    fullyRead: boolean
    apply: boolean
    stats: AiredShowStats
    result: AiredScanResult
  },
): Promise<void> {
  const { showId, showTitle, episode, roster, fullyRead, apply, stats, result } = ctx
  const { kstDay, episodeNumber, videos } = episode

  // 1. Épisode : créer la row si absente, ne combler le numéro que s'il est
  // null (une valeur existante fait autorité — leçon carrd décalé 2026-07-18).
  const { data: existingEp } = await supabase
    .from('show_episodes')
    .select('id, episode_number')
    .eq('show_title', showTitle)
    .eq('kst_day', kstDay)
    .maybeSingle()
    .throwOnError()

  if (!existingEp) {
    stats.episodesCreated++
    result.created.push(
      `épisode ${showTitle} ${kstDay}${episodeNumber ? ` #${episodeNumber}` : ''}`,
    )
    if (apply) {
      await supabase.from('show_episodes').upsert(
        {
          show_title: showTitle,
          kst_day: kstDay,
          start_at: slotIso(showId, kstDay),
          ...(episodeNumber != null ? { episode_number: episodeNumber } : {}),
        },
        { onConflict: 'show_title,kst_day' },
      )
    }
  } else if (existingEp.episode_number == null && episodeNumber != null) {
    stats.numbersFilled++
    result.created.push(`numéro ${showTitle} ${kstDay} → #${episodeNumber}`)
    if (apply) {
      await supabase
        .from('show_episodes')
        .update({ episode_number: episodeNumber })
        .eq('id', existingEp.id)
    }
  }

  // 2. Présence : quels groupes du roster ces vidéos prouvent-elles ?
  const performances = videos.filter((v) => !NOT_A_PERFORMANCE_RE.test(v.title))
  const videosByGroup = new Map<string, UploadItem[]>()
  // `proofByGroup` ⊂ `videosByGroup` : uniquement les vidéos qui ne nomment
  // QU'UN artiste du roster. Un titre qui en cite deux ne dit pas lequel est
  // passé — le titre de chanson peut être un nom de groupe (« hrtz.wav -
  // Highlight » créait un passage du groupe Highlight). Seule cette preuve
  // franche autorise une CRÉATION ; le reste sert au classement des scènes.
  const proofByGroup = new Map<string, UploadItem[]>()
  for (const v of performances) {
    const gids = groupsInTitle(creditOf(v.title, showId), roster)
    for (const gid of gids) {
      videosByGroup.set(gid, [...(videosByGroup.get(gid) ?? []), v])
      if (gids.length === 1) proofByGroup.set(gid, [...(proofByGroup.get(gid) ?? []), v])
    }
  }

  const { from, to } = dayBounds(kstDay)
  // Une lecture ratée arrête tout : la croire vide ajouterait chaque passage une seconde fois.
  const { data: existing } = await supabase
    .from('events')
    .select(PASSAGE)
    .eq('type', 'music_show')
    .eq('title', showTitle)
    .gte('start_at', from)
    .lt('start_at', to)
    .throwOnError()
  const existingByGroup = new Map(existing.map((e) => [e.group_id, e]))

  // 3. Passages absents du lineup prévisionnel : la vidéo prouve la diffusion.
  const startAt = existing[0]?.start_at ?? slotIso(showId, kstDay)
  for (const [groupId, proof] of proofByGroup) {
    if (existingByGroup.has(groupId)) continue
    result.created.push(
      `passage ${showTitle} ${kstDay} — ${roster.nameById.get(groupId)} ×${proof.length}  ←  ${proof[0].title}`,
    )
    if (!apply) {
      stats.eventsCreated++
      continue
    }
    const { data: inserted, error } = await supabase
      .from('events')
      .insert({
        group_id: groupId,
        // source_url RESTE la clé d'idempotence commune des music_show : le
        // scraper de lineups doit reconnaître cette row comme la sienne,
        // sinon il en réinsère une seconde au prochain passage.
        source_url: SOURCE_URL,
        type: 'music_show',
        title: showTitle,
        start_at: startAt,
        status: 'confirmed',
        // Créé PARCE QU'une vidéo du diffuseur nomme ce groupe sur cet
        // épisode : c'est un passage prouvé, pas une annonce.
        lineup_state: 'aired',
        ...(episodeNumber != null ? { episode_number: episodeNumber } : {}),
      })
      .select(PASSAGE)
      .maybeSingle()
    if (error) {
      result.errors.push(`insert ${showTitle} ${kstDay}: ${error.message}`)
      continue
    }
    stats.eventsCreated++
    if (inserted) existingByGroup.set(groupId, inserted)
  }

  // 4. stage_url : meilleur candidat DANS l'épisode (plus aucune fenêtre de
  // publication à respecter — l'appartenance est prouvée par la date du titre).
  const allNames = [...videosByGroup.keys()].map((id) => roster.nameById.get(id) ?? '')
  const ranked = new Map<string, UploadItem[]>()
  const idsToCheck = new Set<string>()
  for (const [groupId, event] of existingByGroup) {
    // Sa vidéo est bloquée quelque part (MBC et SBS, au Japon) : reste à trouver l'autre.
    const wantsAlt = Boolean(event.video_blocked_in?.length) && !event.stage_alt_url
    if (event.stage_url && !wantsAlt) continue
    if (!event.stage_url) stats.stagePending++
    const name = roster.nameById.get(groupId)
    if (!name) continue
    const aliases = roster.aliasesById.get(groupId) ?? []
    const scored = (videosByGroup.get(groupId) ?? [])
      .map((u) => ({ u, s: stageScore(u.title, name, allNames, aliases, true) ?? -99 }))
      // Seuil 0, pas MIN_STAGE_SCORE : ce dernier compense l'incertitude
      // d'appartenance de l'ancien chemin (fenêtre de publication floue). Ici
      // la date de diffusion est LUE dans le titre — il ne reste au score qu'à
      // classer et à écarter les dérivés (fancam, interview, #shorts, collab
      // multi-artistes), tous négatifs. Sans ça les scènes d'Inkigayo
      // (« [안방1열 풀캠4K] 파우 'Flavor' (POW FullCam) @SBS Inkigayo 260816 »,
      // score 0 : ni « 방송 » ni séparateur) étaient toutes rejetées.
      .filter((c) => c.s >= 0)
      .sort((a, b) => b.s - a.s || Date.parse(a.u.publishedAt) - Date.parse(b.u.publishedAt))
      .slice(0, 6)
      .map((c) => c.u)
    if (scored.length === 0) continue
    if (!event.stage_url) stats.stageCandidates++
    ranked.set(groupId, scored)
    for (const c of scored) idsToCheck.add(c.videoId)
  }

  if (idsToCheck.size > 0) {
    try {
      const { details, calls } = await fetchVideoDetails([...idsToCheck], apiKey)
      result.units += calls
      for (const [groupId, candidates] of ranked) {
        const event = existingByGroup.get(groupId)!
        const patch = stageVideos(event, candidates, details)
        if (!patch) continue
        if (!apply) {
          if (patch.stage_url) stats.stagesLinked++
          continue
        }
        const { error } = await supabase.from('events').update(patch).eq('id', event.id)
        if (error) result.errors.push(`stage ${showTitle} ${kstDay}: ${error.message}`)
        else if (patch.stage_url) stats.stagesLinked++
      }
    } catch (e) {
      result.errors.push(`videos.list ${showId}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  // 5. État de chaque passage de l'épisode : `aired` si une vidéo du diffuseur
  // nomme le groupe, `unconfirmed` sinon. La preuve est `videosByGroup`, PAS
  // `stage_url` — sur 30 jours, 39 passages n'ont pas de `stage_url` mais
  // seulement 30 n'ont aucune vidéo : les 9 autres sont bien passés, leur
  // vidéo n'a simplement pas franchi le scoring ou la durée.
  //
  // Seuls les épisodes BIEN COUVERTS sont concluants : un diffuseur ne poste
  // pas toujours toutes ses scènes, et sur un épisode mal moissonné l'absence
  // de vidéo ne prouve rien. En dessous du seuil on ne touche à rien — les
  // rows gardent leur état précédent plutôt que d'être dégradées à tort.
  // (M Countdown EP.941 du 13/08 : 22 vidéos, spécial « Summer Camp » — 9 des
  // 10 groupes annoncés n'y sont jamais passés.)
  const conclusive = fullyRead && videos.length >= 8 && videosByGroup.size >= 3
  // « PLAY FESTA », le 29 octobre 2026 : Wikipedia le comptait dans la pause de M Countdown.
  if (apply && conclusive)
    await supabase
      .from('show_preemptions')
      .delete()
      .eq('show_title', showTitle)
      .eq('kst_day', kstDay)

  const parEtat: Record<'aired' | 'unconfirmed', string[]> = { aired: [], unconfirmed: [] }
  for (const [groupId, event] of existingByGroup) {
    const etat = nextLineupState({
      hasVideo: videosByGroup.has(groupId) || event.stage_url !== null,
      current: event.lineup_state,
      conclusive,
    })
    if (!etat) continue
    if (etat === 'unconfirmed')
      stats.unconfirmed.push(`${showTitle} ${kstDay} — ${roster.nameById.get(groupId) ?? groupId}`)
    if (event.lineup_state !== etat) parEtat[etat].push(event.id)
  }
  stats.stateChanged += parEtat.aired.length + parEtat.unconfirmed.length
  if (!apply) return
  for (const etat of ['aired', 'unconfirmed'] as const) {
    if (parEtat[etat].length === 0) continue
    const { error } = await supabase
      .from('events')
      .update({ lineup_state: etat })
      .in('id', parEtat[etat])
    if (error) result.errors.push(`lineup_state ${etat} ${showTitle} ${kstDay}: ${error.message}`)
  }
}
