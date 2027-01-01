/**
 * Scraper du fan-aggregator `liveshowupdates.carrd.co` : couvre les 6 music
 * shows hebdo k-pop (The Show, Show Champion, M Countdown, Music Bank, Music
 * Core, Inkigayo) en une seule fetch. Le contenu est rendu via le proxy
 * `r.jina.ai` (bypasse les anti-bots + extrait le markdown rendu).
 *
 * Format observé (fixture 2026-05-29) :
 *   ## ✧*̥˚ {SHOW NAME}{punctuation} *̥˚✧
 *   ...
 *   ### Episode: NNN
 *   <meta line with time + date + MCs ; ordre/format légèrement différent par show>
 *   **Line up**   (ou variante avec emphasis)
 *
 *    Artist1 / Artist2 / Artist3 / …
 *
 * Parser tolérant aux variations (whitespace, emphasis Markdown, ordre des
 * champs, lineups multi-paragraphe pour Inkigayo).
 */

import { kstDayKey } from '@/lib/events/date'
import {
  SHOW_DESCRIPTORS,
  type Break,
  type ParsedLineup,
  type ShowId,
  type SourceScraper,
} from '../types'
import { fetchViaJina } from '../jina-fetch'

// Clé d'IDENTITÉ (row `sources`, unique(group,type,start,source_url)) : ne pas
// la changer, elle dédoublonne tout l'historique music show.
export const SOURCE_URL = 'https://liveshowupdatess.carrd.co/'
// Adresse réellement LUE. Le compte a déménagé (un seul « s ») : l'ancienne page
// n'est plus qu'un bouton « le lien a changé ». Le parser y trouvait 0 lineup
// sans erreur, et la source primaire est restée muette du 2026-09-08 au 23/12.
const FETCH_URL = 'https://liveshowupdates.carrd.co/'
const SOURCE_LABEL = 'live-show-updates'

interface SectionPattern {
  id: ShowId
  headerMarker: RegExp
}

// Ordre = ordre des matchers. Le check `SHOW CHAMPION` doit passer avant
// `THE SHOW` car le second matche le premier en substring lâche.
const SECTION_PATTERNS: SectionPattern[] = [
  { id: 'show-champion', headerMarker: /SHOW CHAMPION/i },
  { id: 'm-countdown', headerMarker: /M Countdown|MCountdown|Mnet.*Countdown/i },
  { id: 'music-bank', headerMarker: /Music Bank/i },
  { id: 'music-core', headerMarker: /Music Core/i },
  { id: 'inkigayo', headerMarker: /INKIGAYO/i },
  { id: 'the-show', headerMarker: /THE SHOW/i },
]

const SECTION_HEADER_RE = /^##\s+✧.+✧\s*$/

export interface RawLineup {
  show: ShowId
  episodeNumber: number
  monthDay: string // "MM/DD"
  time12h: string // ex "6:00pm", "4:57pm"
  isHighlight: boolean
  artistsRaw: string[]
}

export type { ParsedLineup }

/**
 * La page porte-t-elle au moins un bandeau de show ? Vrai même pendant les
 * pauses de fin d'année (les bandeaux restent, sans lineup) — faux sur une page
 * de redirection, un anti-bot ou une refonte du site.
 */
export function hasShowSections(markdown: string): boolean {
  return markdown.split('\n').some((l) => SECTION_HEADER_RE.test(l) && detectShow(l) !== null)
}

/**
 * Découpe le markdown carrd en blocs de section (un par show) en se basant sur
 * le header `## ✧*̥˚ {NAME} *̥˚✧`. Les sections de la zone "Show Times & Lineup
 * Info" (early sections, sans Episode) sont ignorées via la présence du marker
 * `Episode:` qui n'apparaît que dans les blocs de lineup.
 */
function splitSections(markdown: string): string[] {
  // Header de section : ligne commençant par `## ` qui contient `✧` et un nom de show.
  const lines = markdown.split('\n')
  const sections: string[] = []
  let current: string[] | null = null
  for (const line of lines) {
    if (SECTION_HEADER_RE.test(line)) {
      if (current) sections.push(current.join('\n'))
      current = [line]
    } else if (current) {
      current.push(line)
    }
  }
  if (current) sections.push(current.join('\n'))
  // Garder seulement les sections qui ont au moins une ligne "Episode:".
  return sections.filter((s) => /Episode:\s*\d+/i.test(s))
}

function detectShow(section: string): ShowId | null {
  // On lit le header (1ʳᵉ ligne) pour matcher le bon show.
  const headerLine = section.split('\n', 1)[0] ?? ''
  for (const def of SECTION_PATTERNS) {
    if (def.headerMarker.test(headerLine)) return def.id
  }
  return null
}

function parseEpisodeNumber(section: string): number | null {
  const m = section.match(/Episode:\s*(\d+)/i)
  return m ? Number(m[1]) : null
}

/**
 * Extrait `MM/DD` + `H:MMpm` (ou `am`) où qu'ils soient dans la section.
 * La carrd publie le marker `MM/DD` derrière `||` et le time juste avant.
 *   Exemples observés :
 *     "6:00pm KST || 06/02 MCs: ~"
 *     "5:00 pm KST || 05/27 MCs: ..."
 *     "# MCs: ... 6:00pm KST || 05/28"
 *     "New MCs: ... 4:57pm KST || 05/29"
 *     "3:25pm KST* || 05/31"
 */
function parseTimeAndDate(section: string): { time12h: string; monthDay: string } | null {
  // Tolère espaces variables et un éventuel astérisque après KST.
  const re = /(\d{1,2}:\d{2}\s*(?:am|pm))\s*KST\*?\s*\|\|\s*(\d{1,2}\/\d{1,2})/i
  const m = section.match(re)
  if (!m) return null
  return {
    time12h: m[1].replace(/\s+/g, '').toLowerCase(),
    monthDay: m[2],
  }
}

function isHighlightBroadcast(section: string): boolean {
  return /highlight\s+broadcast/i.test(section)
}

/**
 * Extrait la ligne de lineup. La structure est :
 *   **Line up** (ou variantes Markdown)
 *
 *   Artist1 / Artist2 / …
 *
 * Pour Show Champion en highlight, le marker est différent
 *   `**The weeks episode is a highlight broadcast** with previous stages from:`
 *   suivi du même format de slash list.
 *
 * Pour Inkigayo, le lineup peut s'étaler sur 2 paragraphes (le 1ᵉʳ finit par
 * "/", le 2ᵉ contient le dernier artiste). On concat tout jusqu'au prochain
 * séparateur (`───`, lien `[Available`, ou ligne vide après une ligne sans /).
 */
function extractArtistsRaw(section: string): string[] {
  const lines = section.split('\n')
  // Trouver l'index de la ligne marker.
  let startIdx = -1
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (
      /\*\*\s*Line\s*up\s*\*\*/i.test(line) ||
      /highlight\s+broadcast.*?from/i.test(line) ||
      /previous\s+stages/i.test(line)
    ) {
      startIdx = i
      break
    }
  }
  if (startIdx === -1) return []

  // Collecter les lignes après le marker jusqu'à un séparateur.
  const collected: string[] = []
  for (let i = startIdx + 1; i < lines.length; i++) {
    const raw = lines[i]
    const line = raw.trim()
    if (!line) {
      // Une ligne vide après qu'on a déjà collecté quelque chose qui ne finit
      // pas par "/" termine la collecte. Sinon on continue (Inkigayo cas).
      if (collected.length > 0 && !collected[collected.length - 1].trim().endsWith('/')) break
      continue
    }
    // Stop markers.
    if (/^[─⋆⋅☆]+$/u.test(line)) break
    if (/^\[Available/i.test(line)) break
    if (/^#\s*\[Available/i.test(line)) break
    if (/^\*\s*\[Back/i.test(line)) break
    if (/^\*\s*\[/.test(line)) break // bullet link list
    if (/^\*The/i.test(line)) break // "*The lineup is subject to change"
    if (/^\*Note/i.test(line)) break
    if (/^\*Needs/i.test(line)) break
    if (/^\*\s/.test(line)) break // bullet
    collected.push(line)
  }

  // Joindre + split sur " / ".
  const joined = collected.join(' ')
  // Strip un éventuel "[Available...](...)" résiduel inline (Music Bank).
  const cleaned = joined.replace(/#?\s*\[Available[^\]]*\]\([^)]*\)/gi, '')
  const parts = cleaned
    .split('/')
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
  // Filtrer les bouts qui ressemblent à du noise post-lineup
  // ("The winner should still be announced later!" après le dernier artiste).
  const NOISE = /winner|announced|later|highlight/i
  const stopAt = parts.findIndex((p) => NOISE.test(p))
  return stopAt === -1 ? parts : parts.slice(0, stopAt)
}

/** Pure parser : markdown → liste de lineups bruts. Pas de fetch. */
export function parseLineups(markdown: string): RawLineup[] {
  const out: RawLineup[] = []
  for (const section of splitSections(markdown)) {
    const show = detectShow(section)
    if (!show) continue
    const episodeNumber = parseEpisodeNumber(section)
    if (episodeNumber === null) continue
    const td = parseTimeAndDate(section)
    if (!td) continue
    const artistsRaw = extractArtistsRaw(section)
    if (artistsRaw.length === 0) continue
    out.push({
      show,
      episodeNumber,
      monthDay: td.monthDay,
      time12h: td.time12h,
      isHighlight: isHighlightBroadcast(section),
      artistsRaw,
    })
  }
  return out
}

/**
 * Convertit `MM/DD` + `HH:MMam/pm` (KST) en ISO UTC.
 * Inférence d'année : on choisit l'année qui place la date la plus proche de
 * `now` dans une fenêtre ±180 jours. Couvre le cas wrap fin/début d'année.
 */
export function buildStartAtIso(monthDay: string, time12h: string, now: Date): string | null {
  const dm = monthDay.match(/^(\d{1,2})\/(\d{1,2})$/)
  if (!dm) return null
  const month = Number(dm[1])
  const day = Number(dm[2])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null

  const tm = time12h.toLowerCase().match(/^(\d{1,2}):(\d{2})(am|pm)$/)
  if (!tm) return null
  let hour = Number(tm[1])
  const minute = Number(tm[2])
  const period = tm[3]
  if (period === 'pm' && hour !== 12) hour += 12
  if (period === 'am' && hour === 12) hour = 0
  if (hour > 23 || minute > 59) return null

  // Trouve l'année la plus proche.
  const candidates = [now.getUTCFullYear() - 1, now.getUTCFullYear(), now.getUTCFullYear() + 1]
  const nowMs = now.getTime()
  let bestIso: string | null = null
  let bestDelta = Infinity
  for (const year of candidates) {
    // KST = UTC+9. On veut une date qui représente "year-month-day HH:MM en KST".
    // En UTC, c'est "year-month-day HH:MM" minus 9h.
    const utcHour = hour - 9
    const ms = Date.UTC(year, month - 1, day, utcHour, minute)
    const delta = Math.abs(ms - nowMs)
    if (delta < bestDelta) {
      bestDelta = delta
      bestIso = new Date(ms).toISOString()
    }
  }
  return bestIso
}

export function withStartAt(lineups: RawLineup[], now: Date): ParsedLineup[] {
  const out: ParsedLineup[] = []
  for (const l of lineups) {
    const iso = buildStartAtIso(l.monthDay, l.time12h, now)
    if (!iso) continue
    out.push({
      show: l.show,
      episodeNumber: l.episodeNumber,
      startAtIso: iso,
      isHighlight: l.isHighlight,
      artistsRaw: l.artistsRaw,
      sourceLabel: SOURCE_LABEL,
    })
  }
  return out
}

/** Fetch + parse. Renvoie les lineups avec date ISO calculée. */
async function fetchAllLineups(now: Date = new Date()): Promise<ParsedLineup[]> {
  const markdown = await fetchViaJina(FETCH_URL)
  if (!hasShowSections(markdown)) {
    throw new Error(
      `carrd 200 mais aucun bandeau de show : ${FETCH_URL} (${markdown.length} o, début ${JSON.stringify(markdown.slice(0, 120))})`,
    )
  }
  return withStartAt(parseLineups(markdown), now)
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const NOTICE_DATE_RE = new RegExp(
  `\\b(${MONTHS.join('|')})[a-z]*\\.?\\s*(\\d{1,2})(?:st|nd|rd|th)?\\b`,
  'gi',
)

/**
 * Les pauses de sa rubrique « NOTICES » : « Music Bank won't be airing next week and the flowing
 * dates: Dec 11th, Dec 18th, Dec 25th and Jan1st ». Une date de reprise n'est pas une pause : on
 * s'arrête à « return », « back » ou « until ».
 */
export function parseNotices(markdown: string, now: Date): Break[] {
  const start = markdown.search(/^## .*NOTICES/m)
  if (start === -1) return []
  const end = markdown.indexOf('[Back]', start)
  return markdown
    .slice(start, end === -1 ? undefined : end)
    .split('⋆⋅☆⋅⋆')
    .flatMap((notice) => {
      const [, title = '', text = ''] = /\*\*([^*]+)\*\*([^]*)/.exec(notice) ?? []
      const show = SHOW_DESCRIPTORS.find((s) => s.id === detectShow(title))
      if (!show || !/won.?t|not air|no show|break/i.test(text)) return []
      const [announced] = text
        .replace(/\([^)]*\)/g, ' ')
        .split(/\b(?:return|resum|back|until|till)/i)
      return [...announced.matchAll(NOTICE_DATE_RE)].flatMap(([, month, day]) => {
        const date = `${MONTHS.indexOf(month.toLowerCase()) + 1}/${day}`
        const noon = buildStartAtIso(date, '12:00pm', now)
        return noon
          ? [{ showTitle: show.displayName, kstDay: kstDayKey(noon), sourceUrl: FETCH_URL }]
          : []
      })
    })
}

export async function fetchNotices(now: Date): Promise<Break[]> {
  return parseNotices(await fetchViaJina(FETCH_URL), now)
}

export const liveShowUpdatesSource: SourceScraper = {
  label: SOURCE_LABEL,
  sourceUrl: SOURCE_URL,
  shows: ['the-show', 'show-champion', 'm-countdown', 'music-bank', 'music-core', 'inkigayo'],
  fetch: fetchAllLineups,
}
