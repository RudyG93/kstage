/**
 * Fallback scraper KBS Music Bank — page officielle KBS, accessible via Jina.
 *
 * Format observé (fixture 2026-05-29) :
 *   - Marker lineup principal : `<<뮤직뱅크 X월 Y일 출연자>>{artist1}, {artist2}, …`
 *     → sa date est la SEULE qui date le lineup. Pendant une pause, la page
 *     garde le dernier lineup : redaté sur « le prochain vendredi », celui du
 *     04/12/2026 a créé trois faux épisodes (11, 18 et 25/12).
 *   - `2TV 금 17:00 방송` : un texte fixe, l'émission passe plutôt vers 17 h 15.
 *
 * Le numéro d'épisode courant n'est pas exposé de façon fiable (les archives
 * mentionnent `NNNN회 YYYY.MM.DD` pour les épisodes passés mais pas le courant).
 */

import type { ParsedLineup, SourceScraper } from '../types'
import { kstDayKey } from '@/lib/events/date'
import { fetchViaJina } from '../jina-fetch'
import { usualStartIso } from '../slots'
import { buildStartAtIso } from './live-show-updates'

const SOURCE_URL = 'https://program.kbs.co.kr/2tv/enter/musicbank/pc/index.html'
const SOURCE_LABEL = 'kbs-music-bank'

/** Pure : extrait le lineup depuis le markdown brut. */
export function parseKbsMusicBank(markdown: string): {
  artistsRaw: string[]
  /** « M/D » du marqueur : le jour de diffusion de CE lineup. */
  monthDay: string
} | null {
  // Lineup : `<<뮤직뱅크 X월 Y일 출연자>>artist1, artist2, …`
  // On capture jusqu'à la prochaine balise markdown `![Image` ou fin de ligne.
  const lineupMatch = markdown.match(
    /<<뮤직뱅크\s*(\d+)월\s*(\d+)일\s*출연자>>([^\n!]+?)(?:!\[Image|\n|$)/,
  )
  if (!lineupMatch) return null

  // Strip `(feat. …)` / `(ft. …)` AVANT le split sur "," : la virgule interne
  // au feat. ("(feat. TARZZAN, WOOCHAN)") fausserait le découpage des artistes.
  const cleaned = lineupMatch[3].replace(/\s*\(\s*(?:feat\.?|ft\.?)[^)]*\)/gi, '')
  const artistsRaw = cleaned
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
  if (artistsRaw.length === 0) return null

  return { artistsRaw, monthDay: `${lineupMatch[1]}/${lineupMatch[2]}` }
}

/**
 * Fetch + parse. Renvoie un `ParsedLineup` unique (ou [] si pas de lineup daté).
 */
export async function fetchKbsMusicBank(now: Date = new Date()): Promise<ParsedLineup[]> {
  const markdown = await fetchViaJina(SOURCE_URL)

  const parsed = parseKbsMusicBank(markdown)
  if (!parsed) return []

  // La page ne donne que le jour : l'année se déduit, l'heure est celle du créneau habituel.
  const date = buildStartAtIso(parsed.monthDay, '12:00pm', now)
  if (!date) return []
  const [year, month, day] = kstDayKey(date).split('-').map(Number)
  const startAtIso = usualStartIso('music-bank', { year, month, day })
  if (!startAtIso) return []

  return [
    {
      show: 'music-bank',
      episodeNumber: null,
      startAtIso,
      isHighlight: false,
      artistsRaw: parsed.artistsRaw,
      sourceLabel: SOURCE_LABEL,
    },
  ]
}

export const kbsMusicBankSource: SourceScraper = {
  label: SOURCE_LABEL,
  sourceUrl: SOURCE_URL,
  shows: ['music-bank'],
  fetch: fetchKbsMusicBank,
}
