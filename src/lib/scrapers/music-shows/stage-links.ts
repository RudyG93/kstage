import {
  resolveChannel,
  fetchUploadsPage,
  fetchVideoDetails,
  type UploadItem,
  type VideoDetails,
} from '../youtube'
import { matchesGroup, mentionsArtist, namesSoloist } from '../group-match'
import { SHOW_DESCRIPTORS, type ShowId } from './types'
import type { ServiceClient } from '@/lib/supabase/service'

// Enrichissement « stage links » (demande Rudy 2026-07-03) : après diffusion,
// les chaînes officielles des diffuseurs postent la vidéo du passage de chaque
// groupe. On écrit l'URL de cette vidéo dans `stage_url` (colonne dédiée,
// migration 0039) → `eventHref` route alors le bandeau vers YouTube.
// ⚠️ Ne JAMAIS écrire dans `source_url` : il fait partie de la clé
// d'idempotence du scraper (group_id, type, start_at, source_url) — le muter
// faisait réinsérer une row doublon à chaque re-scrape (SCRAPING.md §3.14,
// 14 paires en prod avant le fix).
//
// Chaînes VÉRIFIÉES via channels.list/forHandle le 2026-07-03 (règle : jamais
// de handle deviné) :
//   @KBSKpop 10.3M · @MBCkpop 11.5M · @sbskpop 8.7M · @Mnet 22.5M ·
//   @ALLTHEKPOP 6.9M (MBC M / Show Champion) · @thekpop 2.9M (SBS M / The Show)
export const STAGE_CHANNELS: Record<ShowId, string> = {
  'music-bank': 'https://www.youtube.com/@KBSKpop',
  'music-core': 'https://www.youtube.com/@MBCkpop',
  inkigayo: 'https://www.youtube.com/@sbskpop',
  'm-countdown': 'https://www.youtube.com/@Mnet',
  'show-champion': 'https://www.youtube.com/@ALLTHEKPOP',
  'the-show': 'https://www.youtube.com/@thekpop',
}

// Le titre d'une vidéo de passage porte le nom du show (EN ou KR) — SAUF le
// nouveau format SBS (constaté 2026-07-13) : « Song - Group | SBS 260712 방송 »
// sans « Inkigayo » nulle part. On accepte donc aussi « SBS <YYMMDD> 방송 » :
// la fenêtre ±[12h, 4j] autour de la diffusion et le match du groupe font le
// reste (l'Inkigayo du 12/07 est resté pending à cause de ça — les 3 stages
// existaient sur @sbskpop, tous rejetés avant scoring).
export const STAGE_TITLE_MARKERS: Record<ShowId, RegExp> = {
  'music-bank': /music ?bank|뮤직뱅크/i,
  'music-core': /music ?core|음악중심|쇼! 음악중심/i,
  inkigayo: /inkigayo|인기가요|sbs\s*\d{6}\s*방송/i,
  'm-countdown': /m ?countdown|엠카운트다운/i,
  'show-champion': /show ?champion|쇼챔피언/i,
  'the-show': /the ?show|더쇼|sbs\s*\d{6}\s*방송/i,
}

const DISPLAY_TO_ID = new Map<string, ShowId>(SHOW_DESCRIPTORS.map((s) => [s.displayName, s.id]))

/** displayName DB (« Music Bank ») → ShowId (« music-bank »). */
export function showIdFromTitle(title: string): ShowId | null {
  return DISPLAY_TO_ID.get(title) ?? null
}

// Fenêtre de publication acceptée autour de la diffusion : les stages sortent
// entre l'heure H (clips quasi-live) et quelques jours après.
const BEFORE_MS = 12 * 60 * 60 * 1000
const AFTER_MS = 4 * 24 * 60 * 60 * 1000

// Une vraie perf dure ≥ 60 s ; les clips dérivés des mêmes chaînes (Shorts,
// réactions) sont plus courts. Validé par videos.list avant écriture.
export const MIN_STAGE_DURATION_SEC = 60

// Score minimal pour lier : mieux vaut le repli page-groupe qu'un lien vers un
// segment variety ou une caption Shorts (2 faux positifs réels aux runs 1-2).
const MIN_STAGE_SCORE = 1

// Contenus NON-stage des mêmes chaînes : interview, making, behind,
// fancam/selfcam, réaction… Faux positif réel du 2026-07-09 : « '컴백 인터뷰'
// i-dle #엠카운트다운 EP.936 | Mnet 방송 » scorait +3 (EP+방송 et « | ») et a
// été lié comme stage. Un vrai passage ne porte aucun de ces marqueurs.
// « FAN PICK CAM », « 원픽캠 » et « 보컬캠 » suivent UN membre : 35 passages de The Show
// montraient l'un d'eux à la place du groupe (2027-01-02). « [BEST ROOKIE] » ouvre les bilans de
// Show Champion, faits d'archives.
// NB : « 풀캠 » (안방1열 풀캠 = plan large du groupe entier, SBS) N'EST PAS
// dérivé — c'est LA vidéo de scène d'Inkigayo/The Show.
const DERIVATIVE_TITLE_RE =
  /^\[best\b|인터뷰|interview|비하인드|behind|메이킹|making|리액션|reaction|백스테이지|backstage|셀프캠|self\s?-?cam|직캠|원픽캠|보컬캠|(?:fan|pick|face)\s?-?cam|얼빡|\btmi\b|소감|jjaeliview|숏들어가요|엔딩요정|ending fairy|the show choice/i

/** La scène entière porte toujours son jour ou son épisode ; « MJ 무대 보러 갈래? », un extrait, non. */
const AIRED_RE = /\bep\.?\s*\d+|(?<!\d)\d{5,7}(?!\d)/i

/**
 * Score « à quel point ce titre est LA vidéo du passage de ce groupe », ou
 * null si le titre ne mentionne pas le groupe.
 *   +2 marqueur de diffusion (« 방송 », « EP.935 », « 무대 »)
 *   +1 format « Song - Group » / séparateur « | »
 *   −3 titre qui matche AUSSI un autre groupe du même épisode (segments
 *      variety multi-artistes — un vrai stage n'a qu'un artiste)
 *   −5 #shorts, −5 contenu dérivé (cf. DERIVATIVE_TITLE_RE), −5 sans jour ni épisode
 *
 * `strict` : matching par mots ENTIERS (cf. mentionsArtist) — obligatoire dès
 * que le résultat peut CRÉER une ligne en base, sinon « KPOP LIVE STREAM »
 * inventerait un passage d'IVE.
 */
export function stageScore(
  title: string,
  groupName: string,
  otherGroupNames: readonly string[] = [],
  aliases: readonly string[] = [],
  strict = false,
): number | null {
  const matches = strict ? mentionsArtist : matchesGroup
  if (!matches(title, groupName, aliases)) return null
  let score = 0
  if (/방송|무대|\bep\.?\s*\d+/i.test(title)) score += 2
  // « WICKED GAME – USPEER [THE SHOW] » : The Show écrit un tiret long.
  if (/\s[-–|]\s/.test(title)) score += 1
  if (otherGroupNames.some((other) => other !== groupName && matches(title, other))) score -= 3
  if (/#shorts/i.test(title)) score -= 5
  if (DERIVATIVE_TITLE_RE.test(title)) score -= 5
  if (!AIRED_RE.test(title)) score -= 5
  return score
}

export function rankStageCandidates(
  uploads: readonly UploadItem[],
  groupName: string,
  showId: ShowId,
  eventStartAtIso: string,
  otherGroupNames: readonly string[] = [],
  // groups.name_aliases (0061) : hangul officiel, membre facturé — sans eux,
  // « Forever July - 선미 » ou « Ice Cream - 연준 » (slot TXT) ne matchent
  // jamais le nom DB latin (3 stages manquants du MB 1295, 2026-07-18).
  aliases: readonly string[] = [],
): UploadItem[] {
  const marker = STAGE_TITLE_MARKERS[showId]
  const airTime = new Date(eventStartAtIso).getTime()
  const scored: { upload: UploadItem; score: number; published: number }[] = []
  for (const u of uploads) {
    if (!marker.test(u.title)) continue
    const published = new Date(u.publishedAt).getTime()
    if (Number.isNaN(published)) continue
    if (published < airTime - BEFORE_MS || published > airTime + AFTER_MS) continue
    // Matching STRICT : cette fonction décide d'une ÉCRITURE (stage_url,
    // image_url). La règle du projet est « sous-chaîne pour confirmer, mots
    // entiers pour créer », et le défaut permissif la contredisait depuis
    // toujours. Mesuré avant bascule sur les 667 stages déjà liés (titres
    // relus par oembed) : 666/666 passent DÉJÀ le strict — le laxisme
    // n'apportait aucune couverture, seulement du risque.
    const score = stageScore(u.title, groupName, otherGroupNames, aliases, true)
    if (score == null || score < MIN_STAGE_SCORE) continue
    scored.push({ upload: u, score, published })
  }
  return scored.sort((a, b) => b.score - a.score || a.published - b.published).map((s) => s.upload)
}

export interface StageLinkResult {
  scanned: number
  linked: number
  units: number
  byShow: Record<string, { pending: number; linked: number }>
}

export interface StageLinkOptions {
  // Fenêtre d'events à enrichir. Défaut : les 10 derniers jours (cron).
  sinceMs?: number
  untilMs?: number
  // Pages d'uploads par chaîne (50/page). Défaut 2 (cron) ; le BACKFILL des
  // épisodes anciens (3 juil. 5/9, 10 juil. 1/8, pré-0040
  // jamais enrichis) monte à ~40 — les chaînes postent 20-40 vidéos/jour, un
  // épisode de J-15 vit ~600 uploads en profondeur. Early-stop dès que la page
  // dépasse la fenêtre du plus vieil event en attente.
  maxPages?: number
}

/**
 * Enrichit les events music_show de la fenêtre (défaut : 10 jours) encore
 * sans stage avec la vidéo YouTube du passage. Quota : ~(1 + pages) units par
 * show actif, seulement pour les shows ayant des events en attente.
 */
export async function enrichStageLinks(
  supabase: ServiceClient,
  apiKey: string,
  opts: StageLinkOptions = {},
): Promise<StageLinkResult> {
  const since = new Date(opts.sinceMs ?? Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString()
  const now = new Date(opts.untilMs ?? Date.now()).toISOString()
  const maxPages = opts.maxPages ?? 2
  const { data: pending } = await supabase
    .from('events')
    .select('id, title, start_at, stage_url, groups!inner(name, name_aliases, is_solo)')
    .eq('type', 'music_show')
    .gte('start_at', since)
    .lte('start_at', now)
    // « pas encore enrichi » = stage_url absent (source_url n'est plus touché).
    .is('stage_url', null)
    .order('start_at', { ascending: false })

  const result: StageLinkResult = { scanned: 0, linked: 0, units: 0, byShow: {} }
  const events = pending ?? []
  if (events.length === 0) return result

  // Regroupe par show : un seul fetch d'uploads par chaîne.
  const byShow = new Map<ShowId, typeof events>()
  for (const e of events) {
    const showId = showIdFromTitle(e.title)
    if (!showId) continue
    const list = byShow.get(showId) ?? []
    list.push(e)
    byShow.set(showId, list)
  }

  for (const [showId, showEvents] of byShow) {
    const stats = (result.byShow[showId] = { pending: showEvents.length, linked: 0 })
    let uploads: UploadItem[]
    try {
      result.units++
      const channel = await resolveChannel(STAGE_CHANNELS[showId], apiKey)
      uploads = []
      let pageToken: string | undefined
      // maxPages × 50 uploads, du plus récent au plus ancien. Early-stop dès
      // que la page passe sous [plus vieil event − 12 h] : tout ce qui suit est
      // trop ancien pour matcher la fenêtre de publication.
      const oldestAirMs = Math.min(...showEvents.map((e) => Date.parse(e.start_at)))
      for (let page = 0; page < maxPages; page++) {
        result.units++
        const res = await fetchUploadsPage(channel.uploadsPlaylistId, apiKey, pageToken)
        uploads.push(...res.items)
        const last = res.items[res.items.length - 1]
        if (last && Date.parse(last.publishedAt) < oldestAirMs - BEFORE_MS) break
        if (!res.nextPageToken) break
        pageToken = res.nextPageToken
      }
    } catch (e) {
      console.error(`[stage-links] ${showId}: ${e instanceof Error ? e.message : e}`)
      continue
    }

    // Candidats classés par event, puis validation de DURÉE en un videos.list
    // batché (les clips dérivés type Shorts font < 60 s — faux positif du run 1).
    const candidatesByEvent = new Map<string, UploadItem[]>()
    const allIds = new Set<string>()
    // Les autres groupes du même show servent au malus multi-artistes.
    const allGroupNames = showEvents.flatMap((e) => (e.groups?.name ? [e.groups.name] : []))
    for (const event of showEvents) {
      result.scanned++
      const groupName = event.groups?.name
      if (!groupName) continue
      const aliases = event.groups?.name_aliases ?? []
      const ours = event.groups?.is_solo
        ? uploads.filter((u) => namesSoloist(u.title, [groupName, ...aliases]))
        : uploads
      const ranked = rankStageCandidates(
        ours,
        groupName,
        showId,
        event.start_at,
        allGroupNames,
        aliases,
      ).slice(0, 3)
      if (ranked.length === 0) continue
      candidatesByEvent.set(event.id, ranked)
      for (const c of ranked) allIds.add(c.videoId)
    }
    if (candidatesByEvent.size === 0) continue

    let durations: Map<string, VideoDetails>
    try {
      const res = await fetchVideoDetails([...allIds], apiKey)
      durations = res.details
      result.units += res.calls
    } catch (e) {
      console.error(`[stage-links] videos.list ${showId}: ${e instanceof Error ? e.message : e}`)
      continue
    }

    for (const event of showEvents) {
      const ranked = candidatesByEvent.get(event.id)
      if (!ranked) continue
      const hit = ranked.find((c) => {
        const d = durations.get(c.videoId)
        return d?.durationSec != null && d.durationSec >= MIN_STAGE_DURATION_SEC
      })
      if (!hit) continue
      const { error } = await supabase
        .from('events')
        .update({
          stage_url: `https://www.youtube.com/watch?v=${hit.videoId}`,
          image_url: hit.thumbnailUrl,
          video_blocked_in: durations.get(hit.videoId)?.blockedIn ?? null,
        })
        .eq('id', event.id)
      if (!error) {
        result.linked++
        stats.linked++
      }
    }
  }
  return result
}
