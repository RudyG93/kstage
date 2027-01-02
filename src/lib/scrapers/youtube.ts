import type { Database } from '@/types/database'
import { buildEventSlug, generateUniqueSlug } from '@/lib/events/slug'
import { codesByName } from '@/lib/i18n/country'
import { homesOf } from '@/lib/members/homes'
import type { Credit } from './fandom-discography'
import {
  aroundSong,
  isNamesake,
  matchesGroup,
  namesSoloist,
  normalize,
  withoutSong,
} from './group-match'
import { decodeHtmlEntities } from './html-entities'
import { isOfficialMvTitle, isSecondaryVideo, NO_MARKER } from './is-official-mv'
import { detectMvVersion, type MemberRef } from './mv-version'
import { parseTeaser, type Teaser } from './teasers'
import { isOlderThanDays } from '@/lib/events/date'
import type { ServiceClient } from '@/lib/supabase/service'

type EventType = Database['public']['Enums']['event_type']

// Pipeline `playlistItems.list` (1 unit/page de 50), au lieu
// de 2× `search.list` (100 units/call). Coût par source : 1 (channels.list) +
// maxPages (playlistItems) + ~1 (videos.list batché sur les seuls candidats MV)
// ≈ 4-5 units vs 200 avant — prérequis de l'élargissement de couverture.
// Le videos.list apporte en plus `liveBroadcastContent` + `scheduledStartTime` :
// les PREMIERES PROGRAMMÉES deviennent des events datés dans le futur, le seul
// futur que YouTube puisse fournir. Cf. SCRAPING.md §2.

/** 403 quotaExceeded : le quota est global au projet — inutile de continuer. */
export class QuotaExceededError extends Error {
  constructor() {
    super('YouTube API daily quota exceeded')
    this.name = 'QuotaExceededError'
  }
}

export interface UploadItem {
  videoId: string
  title: string // décodé (entities HTML, cf. §3.1)
  description: string // décodé
  publishedAt: string
  thumbnailUrl: string | null
  /** Le wiki le donne pour un clip de cet artiste, seul ou à plusieurs. */
  credit?: Credit
}

export interface VideoDetails {
  liveBroadcastContent: 'none' | 'live' | 'upcoming'
  scheduledStartTime: string | null
  /** Durée en secondes (contentDetails.duration) — null si inconnue (premiere pas encore diffusée). */
  durationSec: number | null
  /** Pays où elle est bloquée (« JP »). */
  blockedIn: string[]
}

// Un vrai MV dure ≥ 75 s : en dessous c'est un teaser/short/extrait, même si le
// titre a passé les gates (audit prod 2026-07-03 : teasers 30 s ingérés faute
// de durée connue). Les premieres à venir n'ont pas de durée → gate inapplicable
// (rattrapées par le re-scan du catalogue une fois diffusées).
export const MIN_MV_DURATION_SEC = 75
/** « Umm... Life » de BIBI dure 53 secondes, et le wiki confirme que c'est son clip. */
const MIN_CREDITED_SEC = 45

/**
 * Parse une durée ISO-8601 YouTube (« PT3M12S », « PT45S », « P0D ») en
 * secondes. Renvoie null si illisible ou nulle (« P0D » = premiere à venir).
 */
export function parseIsoDuration(iso: string | null | undefined): number | null {
  if (!iso) return null
  const m = iso.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/)
  if (!m) return null
  const [, d, h, min, s] = m
  const total =
    (Number(d) || 0) * 86_400 + (Number(h) || 0) * 3600 + (Number(min) || 0) * 60 + (Number(s) || 0)
  return total > 0 ? total : null
}

interface ScrapeResult {
  inserted: number
  skipped: number
  /** Inserts datés dans le futur (premieres programmées). */
  premieres: number
  /** Unités de quota YouTube consommées par ce run. */
  units: number
  /** Teasers récents vus au passage (cf. teaser-ingest.ts). */
  teasers: Teaser[]
  /** Titres que le wiki donne pour ses clips, et que nos règles ont écartés. */
  refused: string[]
}

/** Un teaser plus vieux parle d'une sortie déjà passée. */
const TEASER_MAX_AGE_DAYS = 45

// Contenu dérivé d'un MV (teasers, behinds, makings, reactions…) qu'on ne veut
// PAS classer comme 'mv' : sinon la page /mv/[slug] et la section "MV of the
// month" se remplissent de teasers, behind-the-scenes et reactions au lieu des
// vrais clips. `\b` autour des mots ambigus EN pour éviter les faux négatifs
// (ex. "preview" dans "Recipe Preview" doit matcher mais pas "approval").
//
// Markers hangul ajoutés après audit MCP (cf. SCRAPING.md §3.6) : les chaînes
// officielles K-pop postent massivement du contenu en coréen. Sans ces markers,
// les séries "I-TALK #X : 'XXX' M/V 촬영 비하인드" passaient en 'mv'.
//   비하인드 = "behind"   메이킹 = "making"   티저 = "teaser"
//   리액션 = "reaction"   현장 = "on-site/scene"   예고 = "preview"
const DERIVATIVE_RE =
  /\bbehind\b|\bteaser\b|\btrailer\b|\bmaking[- ]of\b|\brecording\b|\brehearsal\b|\bpractice\b|\bpreview\b|\breaction\b|\(intro\)|highlight medley|highlight clip|schedule poster|\brecipe\b|cheering guide|performance video|dance practice|documentary|r\(ae\)cord|\breplay\b|compilation|\bepisode\b|\bep\.\s*\d+|\bvlog\b|#shorts|비하인드|메이킹|쿠키 ?영상|티저|리액션|현장|예고/i

// Un même MV est souvent posté par la chaîne du
// groupe ET celle du label (ex. ILLIT vs HYBE LABELS — titres identiques au
// préfixe « # » près), avec des videoId/source_url différents : la contrainte
// unique DB ne suffit pas. Dédup par titre normalisé à ±14 jours. L'égalité
// est STRICTE (pas d'inclusion) : « 'Better Things' MV » et « 'Better Things'
// MV (æ-aespa Ver.) » sont deux events légitimes (mv_kind les distingue).
const DUP_WINDOW_MS = 14 * 24 * 60 * 60 * 1000

export function normalizeMvTitle(title: string): string {
  return title
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

/** Formats de clip officiels mais secondaires — cf. is-official-mv.ts. */
const SECONDARY_VISUAL_RE = /\b(performance|special)\s+(video|clip)\b/i

export function detectEventType(rawTitle: string, description: string): EventType {
  // « 𝐂𝐇𝐀𝐒𝐄𝐑 '𝐈𝐍𝐕𝐈𝐍𝐂𝐈𝐁𝐋𝐄' 𝐌𝐕 » : des lettres décorées restent des lettres.
  const title = rawTitle.normalize('NFKC')
  // Early-reject derivatives sur le TITRE SEUL (fix 2026-07-11) : la
  // convention k-pop met la nature du contenu dans le titre (« …MV Teaser »,
  // « …Dance Practice ») ; les DESCRIPTIONS, elles, sont pleines de bruit —
  // tracklists et liens de l'ère. Faux négatif réel : le MV « Hearts2Hearts
  // 'Lemon Tang' MV » (SMTOWN, 2026-06-22) était rejeté 'other' parce que la
  // piste 05 de l'album s'appelle « Secret Recipe » (\brecipe\b, ajouté contre
  // les vidéos de cuisine). Même principe que l'attribution §3.10 (titre seul).
  // Formats secondaires OFFICIELS (« Performance Video », « Special Video ») :
  // ce sont des clips, ils doivent atteindre le gate MV qui décidera s'ils
  // sont le clip principal de la chanson. Leurs dérivés (« … Video Behind »,
  // « … Video Teaser », « … Shoot Sketch ») retombent dans DERIVATIVE_RE.
  if (
    SECONDARY_VISUAL_RE.test(title) &&
    !/behind|teaser|sketch|making|practice|reaction|비하인드|메이킹|티저/i.test(title)
  )
    return 'mv'
  if (DERIVATIVE_RE.test(title)) return 'other'

  const text = `${title} ${description}`
  const lower = text.toLowerCase()
  // MV (clip) en premier : un titre de clip peut aussi mentionner l'album.
  if (/\bmv\b|\bm\/v\b|music video|official video/.test(lower)) return 'mv'
  if (
    /mini album|full album|single album|\balbum\b|\bsingle\b|\bep\b|album release|comeback/.test(
      lower,
    )
  )
    return 'release'
  if (/concert|tour/.test(lower)) return 'concert'
  if (/m countdown|music bank|inkigayo|show champion|the show|music core/.test(lower))
    return 'music_show'
  // 'anniversary' n'est jamais scrapé : les anniversaires sont auto-générés à
  // la volée depuis members.birthday + groups.debut_date (cf. anniversaries.ts).
  // Le scraper YT classait en faux positif tout titre contenant "Debut"
  // (BABYMONSTER "DEBUT SPECIAL"/"PRE-DEBUT SONG"…).
  if (/live|vlive|weverse live|stream/.test(lower)) return 'live'
  return 'other'
}

/** Ce qu'il faut savoir d'un artiste pour reconnaître ses clips. */
export interface ClipArtist {
  name: string | null
  aliases: readonly string[]
  isSolo: boolean
  /** D'un soliste seulement, comme `homes`, ses groupes. */
  realName: string | null
  homes: readonly string[]
}

/**
 * Un homonyme, ou un bout d'un autre nom. Jusqu'à quatre lettres, un nom de scène est souvent
 * un mot : sur la chaîne d'une agence, « M/V » contient un V.
 */
function isSomeoneElse({ title, credit }: UploadItem, artist: ClipArtist): boolean {
  if (!artist.isSolo) return false
  const names = [artist.name ?? '', ...artist.aliases]
  if (artist.realName && isNamesake(title, names, artist.realName)) return true
  const isShort = (name: string) => /^[a-z0-9]{1,4}$/.test(normalize(name))
  return !credit && names.some(isShort) && !namesSoloist(withoutSong(title), names, artist.homes)
}

/**
 * Teaser, coulisses, répétition ? Le nom de la chanson ne compte pas : « DAY6 "Welcome to the
 * Show" M/V » et « 'Live My Life' » d'aespa passaient pour une émission et un concert.
 */
export function isBesideTheClip(title: string): boolean {
  const around = withoutSong(title)
  const { official, reason } = isOfficialMvTitle(around)
  if (official || reason === NO_MARKER) return DERIVATIVE_RE.test(around.normalize('NFKC'))
  return !(SAID_TO_BE_A_CLIP.test(title) && AMBIGUOUS.has(reason))
}
/** « How We Live M/V », « [M/V] SVT PERFORMANCE TEAM », « Music Video | 『DREAM STAGE』 ». */
const AMBIGUOUS = new Set(
  ['live', 'concert', 'stage', 'performance'].map((term) => `blacklist:${term}`),
)
const SAID_TO_BE_A_CLIP = /\bm\/?v\b|\bmusic video\b/i

/**
 * Un clip officiel de cet artiste ? Le titre doit dire « MV », et le nommer : la description,
 * elle, cite souvent toute l'agence. Sauf si le wiki le donne pour son clip : « HUH YUNJIN -
 * 'I ≠ DOLL' » ne dit pas que c'en est un, et « 主打［Gray Zone］MV » ne nomme pas Handong.
 */
export function isClipOf(item: UploadItem, artist: ClipArtist): boolean {
  if (isSomeoneElse(item, artist)) return false
  // « aespa 'Hot Mess' MV » n'est pas de H.O.T., qui lit aussi la chaîne de SM. Un soliste, lui,
  // est parfois nommé avec la chanson : « KISS OF LIFE 'Sugarcoat (NATTY Solo)' MV ».
  const text = artist.isSolo ? item.title : aroundSong(item.title)
  const isNamed = !artist.name || matchesGroup(text, artist.name, artist.aliases)
  if (item.credit && !isBesideTheClip(item.title) && (item.credit === 'alone' || isNamed))
    return true
  return (
    isNamed &&
    isOfficialMvTitle(item.title).official &&
    detectEventType(item.title, item.description) === 'mv'
  )
}

/**
 * start_at d'un candidat : une premiere programmée (`upcoming`/`live`) est
 * datée à son `scheduledStartTime` — c'est un event FUTUR. Une vidéo publiée
 * garde sa date de publication (pour un MV, publication = sortie du clip).
 */
export function pickStartAt(details: VideoDetails | undefined, publishedAt: string): string {
  if (
    details &&
    details.scheduledStartTime &&
    (details.liveBroadcastContent === 'upcoming' || details.liveBroadcastContent === 'live')
  ) {
    return details.scheduledStartTime
  }
  return publishedAt
}

/** fetch + erreurs communes : quota (403 quotaExceeded) → erreur dédiée. */
async function ytFetch(url: string): Promise<unknown> {
  const res = await fetch(url)
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    // 403 quotaExceeded ET 429 rateLimitExceeded : l'API renvoie 429 pour le
    // quota de RECHERCHE (« Quota exceeded for quota metric 'Search Queries' »,
    // constaté le 21/08). Sans ce mapping, la boucle appelante continuait à
    // taper une clé déjà morte au lieu de s'arrêter proprement.
    const exhausted =
      (res.status === 403 && body.includes('quotaExceeded')) ||
      (res.status === 429 && /quota|rateLimitExceeded/i.test(body))
    if (exhausted) throw new QuotaExceededError()
    throw new Error(`YouTube API ${res.status}: ${body.slice(0, 200)}`)
  }
  return res.json()
}

export interface ChannelMeta {
  channelId: string
  uploadsPlaylistId: string
  subscriberCount: number | null
}

/**
 * channels.list (1 unit) : résout l'URL (`/channel/UC…` ou `@handle`) et
 * renvoie en un seul appel l'id, la playlist "uploads" (toutes les vidéos de
 * la chaîne, triées récentes d'abord) et le subscriberCount — notre critère de
 * popularité.
 */
class ChannelNotFound extends Error {}

export async function resolveChannel(channelUrl: string, apiKey: string): Promise<ChannelMeta> {
  const direct = channelUrl.match(/\/channel\/(UC[\w-]+)/)?.[1]
  const handle = decodeURIComponent(channelUrl).match(/@[^/?#\s]+/)?.[0]
  if (!direct && !handle) throw new Error(`Cannot parse channel URL: ${channelUrl}`)
  const selector = direct ? `id=${direct}` : `forHandle=${encodeURIComponent(handle!)}`

  const data = (await ytFetch(
    `https://www.googleapis.com/youtube/v3/channels?part=contentDetails,statistics&${selector}&key=${apiKey}`,
  )) as {
    items?: {
      id: string
      contentDetails?: { relatedPlaylists?: { uploads?: string } }
      statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean }
    }[]
  }
  const item = data.items?.[0]
  const uploads = item?.contentDetails?.relatedPlaylists?.uploads
  if (!item || !uploads) throw new ChannelNotFound(`Channel not found for: ${channelUrl}`)

  const stats = item.statistics
  const subscriberCount =
    stats && !stats.hiddenSubscriberCount && stats.subscriberCount != null
      ? Number(stats.subscriberCount)
      : null

  return { channelId: item.id, uploadsPlaylistId: uploads, subscriberCount }
}

/** Le numéro de cette chaîne, ou `null` si elle n'existe pas. Lève si YouTube ne répond pas. */
export async function findChannel(channelUrl: string, apiKey: string): Promise<string | null> {
  try {
    return (await resolveChannel(channelUrl, apiKey)).channelId
  } catch (e) {
    if (e instanceof ChannelNotFound) return null
    throw e
  }
}

/**
 * Résolution GROUPÉE par channel_id — `channels.list` coûte 1 unit par APPEL,
 * pas par id, et en accepte 50 d'un coup.
 *
 * Le cron appelait `resolveChannel` une fois par source, tous les jours : 351
 * units pour relire un `uploadsPlaylistId` qui ne change jamais, soit 25 % du
 * run (mesuré le 2026-08-24 : 1 370 units, minimum 2 units par source). Les
 * 355 sources ne pointent que 280 chaînes distinctes — 6 appels suffisent.
 *
 * La facturation par appel est vérifiée sur les données de prod, pas seulement
 * sur la documentation : le run `refresh_images` du 2026-08-24 journalise
 * `channels: 235` pour `units: 5` (le même patron de lots existe déjà dans
 * `src/lib/images/refresh.ts`).
 *
 * Une chaîne absente de la réponse n'est PAS retournée : l'appelant doit alors
 * échouer sur cette source. Un repli silencieux la ferait horodater comme
 * scrapée, `stale_sources` ne la verrait jamais, et une chaîne morte
 * deviendrait invisible pour toujours.
 */
export async function resolveChannelsBatch(
  channelIds: readonly string[],
  apiKey: string,
): Promise<{ channels: Map<string, ChannelMeta>; units: number }> {
  const channels = new Map<string, ChannelMeta>()
  const uniques = [...new Set(channelIds.filter(Boolean))]
  let units = 0
  for (let i = 0; i < uniques.length; i += 50) {
    const batch = uniques.slice(i, i + 50)
    units++
    const data = (await ytFetch(
      `https://www.googleapis.com/youtube/v3/channels?part=contentDetails,statistics` +
        `&id=${batch.join(',')}&maxResults=50&key=${apiKey}`,
    )) as {
      items?: {
        id: string
        contentDetails?: { relatedPlaylists?: { uploads?: string } }
        statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean }
      }[]
    }
    for (const item of data.items ?? []) {
      const uploads = item.contentDetails?.relatedPlaylists?.uploads
      if (!uploads) continue
      const stats = item.statistics
      channels.set(item.id, {
        channelId: item.id,
        uploadsPlaylistId: uploads,
        subscriberCount:
          stats && !stats.hiddenSubscriberCount && stats.subscriberCount != null
            ? Number(stats.subscriberCount)
            : null,
      })
    }
  }
  return { channels, units }
}

/** playlistItems.list (1 unit) : une page de 50 uploads, plus récents d'abord. */
export async function fetchUploadsPage(
  playlistId: string,
  apiKey: string,
  pageToken?: string,
): Promise<{ items: UploadItem[]; nextPageToken: string | null }> {
  const data = (await ytFetch(
    `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails` +
      `&playlistId=${playlistId}&maxResults=50${pageToken ? `&pageToken=${pageToken}` : ''}&key=${apiKey}`,
  ).catch((error: unknown) => {
    // Une chaîne sans aucune vidéo n'a pas de liste : c'est vide, pas en panne. La chaîne
    // elle-même vient d'être trouvée par `resolveChannel`.
    if (/playlist identified/.test(String(error))) return {}
    throw error
  })) as {
    items?: {
      snippet?: {
        title?: string
        description?: string
        publishedAt?: string
        thumbnails?: { default?: { url?: string } }
        resourceId?: { videoId?: string }
      }
      contentDetails?: { videoId?: string; videoPublishedAt?: string }
    }[]
    nextPageToken?: string
  }

  const items: UploadItem[] = []
  for (const it of data.items ?? []) {
    const videoId = it.contentDetails?.videoId ?? it.snippet?.resourceId?.videoId
    if (!videoId) continue
    items.push({
      videoId,
      title: decodeHtmlEntities(it.snippet?.title ?? ''),
      description: decodeHtmlEntities(it.snippet?.description ?? ''),
      // videoPublishedAt = publication de la vidéo ; absent pour une premiere
      // pas encore diffusée → fallback sur la date d'ajout à la playlist
      // (pickStartAt la remplacera par scheduledStartTime).
      publishedAt: it.contentDetails?.videoPublishedAt ?? it.snippet?.publishedAt ?? '',
      thumbnailUrl: it.snippet?.thumbnails?.default?.url ?? null,
    })
  }
  return { items, nextPageToken: data.nextPageToken ?? null }
}

/** videos.list (1 unit / 50 ids) : détails premiere des seuls candidats MV. */
export async function fetchVideoDetails(
  videoIds: string[],
  apiKey: string,
): Promise<{ details: Map<string, VideoDetails>; calls: number }> {
  const details = new Map<string, VideoDetails>()
  let calls = 0
  for (let i = 0; i < videoIds.length; i += 50) {
    const chunk = videoIds.slice(i, i + 50)
    calls++
    const data = (await ytFetch(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,liveStreamingDetails` +
        `&id=${chunk.join(',')}&key=${apiKey}`,
    )) as {
      items?: {
        id: string
        snippet?: { liveBroadcastContent?: string }
        contentDetails?: ContentDetails
        liveStreamingDetails?: { scheduledStartTime?: string }
      }[]
    }
    for (const v of data.items ?? []) {
      details.set(v.id, {
        liveBroadcastContent: (v.snippet?.liveBroadcastContent ?? 'none') as
          'none' | 'live' | 'upcoming',
        scheduledStartTime: v.liveStreamingDetails?.scheduledStartTime ?? null,
        durationSec: parseIsoDuration(v.contentDetails?.duration),
        blockedIn: blockedIn(v),
      })
    }
  }
  return { details, calls }
}

/**
 * Détail COMPLET de vidéos ciblées (par id) sous forme d'`UploadItem` — le
 * même contrat que `fetchUploadsPage`, mais pour une liste d'ids venue
 * d'ailleurs que d'une playlist de chaîne (discographie fandom, nuit
 * 2026-08-21). Coût : 1 unit par lot de 50, quelle que soit la chaîne
 * hébergeuse — c'est ce qui permet de récupérer un MV posé sur la chaîne d'un
 * label sans jamais paginer ses milliers d'uploads.
 */
export async function fetchVideosAsUploads(
  videoIds: string[],
  apiKey: string,
): Promise<{ items: UploadItem[]; units: number }> {
  const items: UploadItem[] = []
  let units = 0
  for (let i = 0; i < videoIds.length; i += 50) {
    const chunk = videoIds.slice(i, i + 50)
    units++
    const data = (await ytFetch(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${chunk.join(',')}&key=${apiKey}`,
    )) as {
      items?: {
        id: string
        snippet?: {
          title?: string
          description?: string
          publishedAt?: string
          thumbnails?: Record<string, { url?: string }>
        }
      }[]
    }
    for (const v of data.items ?? []) {
      const sn = v.snippet
      if (!sn?.title || !sn.publishedAt) continue
      items.push({
        videoId: v.id,
        title: decodeHtmlEntities(sn.title),
        description: decodeHtmlEntities(sn.description ?? ''),
        publishedAt: sn.publishedAt,
        thumbnailUrl: sn.thumbnails?.maxres?.url ?? sn.thumbnails?.high?.url ?? null,
      })
    }
  }
  return { items, units }
}

/** Ce que YouTube dit des pays : ceux où la vidéo est bloquée, ou les seuls où elle s'ouvre. */
interface ContentDetails {
  duration?: string
  regionRestriction?: { blocked?: string[]; allowed?: string[] }
}

/** Demande des vidéos par numéro, cinquante à la fois : une unité par demande. */
async function askVideos<T extends { id: string }>(
  videoIds: readonly string[],
  part: 'contentDetails' | 'snippet',
  apiKey: string,
): Promise<{ items: T[]; units: number }> {
  const chunks: string[] = []
  for (let i = 0; i < videoIds.length; i += 50) chunks.push(videoIds.slice(i, i + 50).join(','))
  const items: T[] = []
  for (let i = 0; i < chunks.length; i += 8) {
    const pages = await Promise.all(
      chunks
        .slice(i, i + 8)
        .map((ids) =>
          ytFetch(
            `https://www.googleapis.com/youtube/v3/videos?part=${part}&id=${ids}&key=${apiKey}`,
          ),
        ),
    )
    for (const page of pages as { items?: T[] }[]) items.push(...(page.items ?? []))
  }
  return { items, units: chunks.length }
}

/**
 * Celles qui existent encore, et les pays où chacune est bloquée. YouTube ne répond rien pour une
 * vidéo supprimée ou privée.
 */
export async function fetchLivingVideos(
  videoIds: readonly string[],
  apiKey: string,
): Promise<{ living: Map<string, string[]>; units: number }> {
  const { items, units } = await askVideos<{ id: string; contentDetails?: ContentDetails }>(
    videoIds,
    'contentDetails',
    apiKey,
  )
  return { living: new Map(items.map((video) => [video.id, blockedIn(video)])), units }
}

/** Réservée à quelques pays, elle est bloquée dans tous les autres. */
function blockedIn({ contentDetails }: { contentDetails?: ContentDetails }): string[] {
  const { blocked, allowed } = contentDetails?.regionRestriction ?? {}
  if (!allowed) return (blocked ?? []).toSorted()
  return [...new Set(codesByName().values())].filter((code) => !allowed.includes(code)).toSorted()
}

export interface VideoSnippet {
  title: string
  publishedAt: string
}

/** Le titre et le jour de chaque vidéo encore en ligne. */
export async function fetchSnippets(
  videoIds: readonly string[],
  apiKey: string,
): Promise<{ snippets: Map<string, VideoSnippet>; units: number }> {
  const { items, units } = await askVideos<{ id: string; snippet: VideoSnippet }>(
    videoIds,
    'snippet',
    apiKey,
  )
  return { snippets: new Map(items.map(({ id, snippet }) => [id, snippet])), units }
}

/**
 * La page courante descend-elle DÉJÀ sous le MV le plus récent qu'on possède ?
 * Si oui, la page suivante — forcément plus ancienne — ne peut rien apporter,
 * et on arrête de payer.
 *
 * La preuve est toujours dans une page déjà payée, jamais une supposition :
 * - sans repère (`latestKnown` vide, source neuve), on ne s'arrête jamais ;
 * - une page vide n'autorise aucune conclusion ;
 * - une chaîne qui publie plus d'une page entre deux runs garde sa vidéo la
 *   plus ancienne AU-DESSUS du repère, la garde ne se déclenche pas, et la
 *   pagination continue. Le cas se détecte tout seul.
 */
export function pageReachesKnown(
  items: readonly { publishedAt: string }[],
  latestKnown: number | null,
): boolean {
  if (latestKnown === null || items.length === 0) return false
  const dates = items.map((i) => Date.parse(i.publishedAt)).filter((n) => Number.isFinite(n))
  if (dates.length === 0) return false
  return Math.min(...dates) < latestKnown
}

export async function scrapeGroup(
  source: { id: string; url: string; group_id: string },
  apiKey: string,
  supabase: ServiceClient,
  opts: {
    maxPages?: number
    pageCache?: Map<string, UploadItem[]>
    /** Uploads INJECTÉS (chaînes impaginables type 1theK
     * > 20k uploads) : bypass de la pagination playlist, tout le reste du
     * pipeline (gates titre/durée, dédup ±14 j, slug, mv_kind) inchangé —
     * cf. scripts/backfill-mv-search.ts. */
    uploads?: UploadItem[]
    /** Chaîne déjà résolue par `resolveChannelsBatch` — évite 1 channels.list
     * par source. Absente = résolution unitaire (repli). */
    channel?: ChannelMeta
  } = {},
): Promise<ScrapeResult> {
  // 2 pages = 100 uploads les plus récents : large pour un run quotidien (un
  // nouveau MV est toujours en tête de playlist). Le backfill d'onboarding
  // d'une nouvelle source passe maxPages élevé pour remonter l'historique.
  const maxPages = opts.maxPages ?? 2
  /**
   * Arrêt anticipé de la pagination — UNIQUEMENT pour le run de routine, qui
   * ne demande pas un nombre de pages précis. Tout appelant qui passe
   * `maxPages` explicitement (deep scan, onboarding, backfill) veut remonter
   * l'historique : la garde ne doit pas l'en empêcher.
   *
   * Mesuré le 2026-08-24 : 335 des 351 sources consommaient 2 pages, pour
   * 40 000 vidéos relues par jour et 52 insertions au mieux — zéro certains
   * jours. Une chaîne où rien n'a bougé coûtait 3 units au lieu de 1.
   */
  const stopWhenKnown = opts.maxPages === undefined
  let units = 0

  // Résolution de chaîne SEULEMENT quand il faut paginer sa playlist. Avec des
  // uploads INJECTÉS (discographie fandom, backfill ciblé), la chaîne
  // hébergeuse est hors sujet — et n'est souvent PAS celle de la source (un MV
  // de rookie vit sur la chaîne de son label). Économise aussi 1 unit.
  let channel: ChannelMeta | null = null
  if (!opts.uploads) {
    // Chaîne déjà résolue par le lot du cron : 0 unit. Sinon repli sur la
    // résolution unitaire (scripts, onboarding d'une source sans channel_id) —
    // qui JETTE si la chaîne est introuvable, et c'est voulu : l'exception
    // empêche `last_scraped_at` d'être posé, ce qui est le seul signal dont
    // dispose le check `stale_sources`.
    if (opts.channel) {
      channel = opts.channel
    } else {
      units++
      channel = await resolveChannel(source.url, apiKey)
    }
  }

  // Charge le slug + name + aliases du groupe pour générer les slugs d'events.
  // Le name est nécessaire pour dédupliquer les préfixes quand le titre scrapé
  // commence par le nom du groupe (cf. buildEventSlug). Les name_aliases (0061 :
  // hangul officiel, rebrand NOWADAYS→NOWZ…) participent au title-match — sans
  // eux, un MV titré sous l'alias ne s'attribue jamais (piège 2026-07-14).
  const { data: group } = await supabase
    .from('groups')
    .select('slug, name, name_aliases, is_solo')
    .eq('id', source.group_id)
    .maybeSingle()
    .throwOnError()
  const groupSlug = group?.slug ?? null
  const groupName = group?.name ?? null
  const groupAliases = group?.name_aliases ?? []

  // Membres du groupe (pour detectMvVersion). Charge une seule fois par scrape.
  const { data: membersData } = await supabase
    .from('members')
    .select('id, stage_name, real_name, canonical_id')
    .eq('group_id', source.group_id)
    .throwOnError()
  const members: MemberRef[] = membersData

  // MVs déjà en DB pour ce groupe, toutes chaînes confondues — base de la
  // dédup cross-chaînes. Rechargé à chaque source : les inserts de la
  // chaîne précédente du même groupe sont visibles pour la suivante. Une lecture
  // ratée arrête tout : la croire vide referait entrer chaque clip.
  const { data: existingMvs } = await supabase
    .from('events')
    .select('title, start_at')
    .eq('group_id', source.group_id)
    .eq('type', 'mv')
    .throwOnError()
  const knownMvs = existingMvs.map((e) => ({
    norm: normalizeMvTitle(e.title),
    startAt: new Date(e.start_at).getTime(),
  }))

  // Uploads paginés (récents → anciens), borné par maxPages. Le pageCache
  // (backfill multi-sources) évite de re-paginer une playlist partagée par
  // plusieurs sources du run (HYBE LABELS ×12, SMTOWN ×10 — §3.19) ; valable
  // uniquement à maxPages constant sur le run, ce que le script garantit.
  const cached = opts.uploads ?? (channel ? opts.pageCache?.get(channel.uploadsPlaylistId) : null)
  let items: UploadItem[]
  if (cached) {
    // Les uploads INJECTÉS (search.list, backfill ciblé) arrivent avec des
    // titres HTML-ENCODÉS par l'API (&#39;, &quot; — contrairement à
    // playlistItems, décodé à la construction l.228) : 35 titres pollués en
    // prod le 2026-08-20 via la passe backfill. Décodage idempotent ici =
    // source unique, quel que soit le chemin d'entrée.
    items = cached.map((it) => ({
      ...it,
      title: decodeHtmlEntities(it.title),
      description: decodeHtmlEntities(it.description),
    }))
  } else {
    // Le MV le plus récent qu'on possède déjà pour ce groupe : la page
    // suivante ne contient QUE des vidéos plus anciennes, donc dès qu'une page
    // descend sous ce repère, tout ce qui suit est forcément déjà vu. La preuve
    // est toujours dans une page déjà payée — jamais une supposition. Sans MV
    // connu (source neuve), pas de repère : on pagine normalement.
    const latestKnown = knownMvs.length ? Math.max(...knownMvs.map((m) => m.startAt)) : null

    items = []
    let pageToken: string | undefined
    for (let page = 0; page < maxPages; page++) {
      units++
      const res = await fetchUploadsPage(channel!.uploadsPlaylistId, apiKey, pageToken)
      items.push(...res.items)
      if (!res.nextPageToken) break
      if (stopWhenKnown && pageReachesKnown(res.items, latestKnown)) break
      pageToken = res.nextPageToken
    }
    opts.pageCache?.set(channel!.uploadsPlaylistId, items)
  }

  const isSolo = group?.is_solo ?? false
  const artist: ClipArtist = {
    name: groupName,
    aliases: groupAliases,
    isSolo,
    realName: membersData?.[0]?.real_name ?? null,
    homes: isSolo
      ? await homesOf(
          supabase,
          source.group_id,
          members.map(({ id }) => id),
        )
      : [],
  }
  items = items.filter((item) => !isSomeoneElse(item, artist))

  const teasers = group
    ? items
        .filter((item) => !isOlderThanDays(item.publishedAt, TEASER_MAX_AGE_DAYS))
        .flatMap((item) => parseTeaser(item, { ...group, aliases: groupAliases, members }) ?? [])
    : []

  // Titres d'abord, c'est gratuit : on ne paie le détail que pour les vrais candidats.
  const candidates = items.filter((item) => isClipOf(item, artist))
  let skipped = items.length - candidates.length
  const refused = items
    .filter((item) => item.credit === 'alone' && !isClipOf(item, artist))
    .map(({ title }) => title)

  // Idempotence batchée AVANT l'appel payant : un seul SELECT pour tous les
  // candidats (vs un par item auparavant). L'ordre compte — `fetchVideoDetails`
  // passait ici en premier et on payait un videos.list pour des vidéos déjà
  // ingérées, dont le `details` n'était même jamais lu puisque le skip
  // d'idempotence précède son usage. Mesuré le 2026-08-24 : 170 sources ont
  // fait exactement 1 videos.list, 7 seulement ont produit un insert — 163
  // units par jour pour rien, 12 % du run.
  const existingUrls = new Set<string>()
  if (candidates.length > 0) {
    const { data: existingRows } = await supabase
      .from('events')
      .select('source_url')
      .in(
        'source_url',
        candidates.map((c) => `https://www.youtube.com/watch?v=${c.videoId}`),
      )
      .throwOnError()
    for (const row of existingRows) {
      if (row.source_url) existingUrls.add(row.source_url)
    }
  }
  const fresh = candidates.filter(
    (c) => !existingUrls.has(`https://www.youtube.com/watch?v=${c.videoId}`),
  )
  skipped += candidates.length - fresh.length

  // Détails premiere (scheduledStartTime) des seuls candidats NOUVEAUX.
  let videoDetails = new Map<string, VideoDetails>()
  if (fresh.length > 0) {
    const res = await fetchVideoDetails(
      fresh.map((c) => c.videoId),
      apiKey,
    )
    videoDetails = res.details
    units += res.calls
  }

  let inserted = 0
  let premieres = 0

  for (const item of fresh) {
    const sourceUrl = `https://www.youtube.com/watch?v=${item.videoId}`
    const details = videoDetails.get(item.videoId)

    // Gate durée : un « MV » de moins de 75 s est un
    // teaser/short/extrait — le titre seul ne suffit pas. Les premieres à
    // venir n'ont pas encore de durée (P0D) → non gatées ici.
    if (
      details &&
      details.liveBroadcastContent === 'none' &&
      details.durationSec !== null &&
      details.durationSec < (item.credit ? MIN_CREDITED_SEC : MIN_MV_DURATION_SEC)
    ) {
      console.warn(`[yt] skip too-short MV (${details.durationSec}s): ${item.title}`)
      if (item.credit === 'alone') refused.push(`${item.title} (${details.durationSec} s)`)
      skipped++
      continue
    }

    const startAt = pickStartAt(details, item.publishedAt)
    if (!startAt) {
      // Vidéo privée/dégénérée sans aucune date exploitable.
      skipped++
      continue
    }
    const isPremiere = details?.liveBroadcastContent === 'upcoming'

    // Dédup cross-chaînes (cf. SCRAPING.md §3.9) : même titre normalisé à
    // ±14 jours pour ce groupe → déjà ingéré depuis une autre chaîne, skip.
    // Premier arrivé gagne (l'ordre des sources décide de la chaîne gardée).
    const startAtMs = new Date(startAt).getTime()
    const norm = normalizeMvTitle(item.title)
    const isDuplicate = knownMvs.some(
      (m) => m.norm === norm && Math.abs(m.startAt - startAtMs) <= DUP_WINDOW_MS,
    )
    if (isDuplicate) {
      console.warn(`[yt] skip cross-channel duplicate: ${item.title}`)
      skipped++
      continue
    }

    // Slug pour la route article (`/mv/[slug]`). Skip si on n'a pas pu récupérer
    // le slug du groupe (cas dégénéré ; l'event est inséré sans slug et sera
    // rattrapé par le backfill).
    let slug: string | null = null
    if (groupSlug) {
      const base = buildEventSlug(groupSlug, item.title, groupName)
      slug = await generateUniqueSlug(base, async (candidate) => {
        const { data } = await supabase
          .from('events')
          .select('id')
          .eq('slug', candidate)
          .maybeSingle()
        return Boolean(data)
      })
    }

    // mv_kind + member_id : classification de version (main / performance /
    // member / other_version) — tout ce qui passe le gate est un MV.
    const version = detectMvVersion(item.title, members, groupName ?? undefined)
    // `detectMvVersion` prime quand il a identifié une version de membre ou une
    // autre déclinaison.
    const mvKind =
      version.kind === 'main' && isSecondaryVideo(item.title) ? 'performance' : version.kind

    const { error } = await supabase.from('events').insert({
      group_id: source.group_id,
      source_id: source.id || null,
      source_url: sourceUrl,
      type: 'mv',
      title: item.title,
      description: item.description.slice(0, 500) || null,
      start_at: startAt,
      status: 'confirmed',
      image_url: item.thumbnailUrl,
      slug,
      mv_kind: mvKind,
      member_id: version.memberId,
    })

    if (error) {
      console.error(`Insert failed for ${sourceUrl}:`, error.message)
      skipped++
    } else {
      inserted++
      if (isPremiere) premieres++
      // Visible pour les items suivants du même run (ex. la même vidéo postée
      // deux fois par la chaîne sous des videoId distincts).
      knownMvs.push({ norm, startAt: startAtMs })
    }
  }

  // last_scraped_at : on n'arrive ici que si les fetches ont réussi (les
  // erreurs réseau/quota ont throw plus haut). Au passage, on persiste le
  // channel_id résolu + le subscriberCount (critère de popularité).
  // `source.id` vide = source SYNTHÉTIQUE (ingestion par discographie fandom,
  // sans row sources) → rien à stamper. channel absent = uploads injectés.
  if (source.id) {
    await supabase
      .from('sources')
      .update({
        last_scraped_at: new Date().toISOString(),
        ...(channel
          ? { channel_id: channel.channelId, subscriber_count: channel.subscriberCount }
          : {}),
      })
      .eq('id', source.id)
  }

  return { inserted, skipped, premieres, units, teasers, refused }
}
