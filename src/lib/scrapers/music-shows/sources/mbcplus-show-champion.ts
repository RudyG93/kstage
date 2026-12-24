/**
 * Show Champion, tableau d'affichage officiel de MBC Plus.
 *
 * Un message par épisode, publié la VEILLE vers 15 h (Séoul) :
 *   « 쇼챔피언 621회(1202) 생방송 출연진 »   → programme du 2 décembre
 *   « 쇼챔피언 622회(1209) 하이라이트 방송 »  → best of, personne n'y chante
 *
 * C'est la seule source qui donne ce programme à l'avance : la page imbc
 * (`show-champion.ts`) ne liste que des épisodes déjà diffusés.
 *
 * Dans le message, les têtes d'affiche sont entre guillemets, une par ligne ; les
 * autres suivent « &출연진& », séparées par des « / ».
 */

import { decodeHtmlEntities } from '@/lib/scrapers/html-entities'
import { kstDateTimeToIso } from '../slots'
import type { ParsedLineup, SourceScraper } from '../types'
import { USER_AGENT } from '@/lib/user-agent'

const BOARD =
  'https://m.mbcplus.com/web/program/{page}.do?searchCondition=001005&programMenuSeq=220&programInfoSeq=67'
export const SOURCE_URL = BOARD.replace('{page}', 'contentList')
const SOURCE_LABEL = 'mbcplus-show-champion'

export interface BoardPost {
  id: string
  episodeNumber: number
  isBestOf: boolean
}

/** Le site sème des espaces de largeur nulle au milieu des mots (« 출​연진 »). */
const clean = (text: string) =>
  decodeHtmlEntities(text)
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/** Messages d'épisode, du plus récent au plus ancien. */
export function parseBoard(html: string): BoardPost[] {
  const posts: BoardPost[] = []
  for (const [, id, rawTitle] of html.matchAll(
    /fnGetForm\('220','001005',\s*'(\d+)'\)[^]*?<p class="tit[^"]*">([^<]+)</g,
  )) {
    const title = clean(rawTitle)
    const episode = /(\d+)회/.exec(title)?.[1]
    const isBestOf = title.includes('하이라이트')
    if (!episode || !(isBestOf || title.includes('출연진'))) continue
    posts.push({ id, episodeNumber: Number(episode), isBestOf })
  }
  return posts
}

/** Date, heure et artistes d'un message. */
export function parsePost(html: string): { startAtIso: string; artistsRaw: string[] } | null {
  const body = html.slice(html.indexOf('class="con-box"'))
  const lines = body
    .replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .split('\n')
    .map(clean)

  const date = lines.map((l) => /(\d{4})년 (\d{1,2})월 (\d{1,2})일/.exec(l)).find(Boolean)
  if (!date) return null
  const time = lines.map((l) => /시작 ?: ?(\d{1,2}):(\d{2})/.exec(l)).find(Boolean)
  const startAtIso = kstDateTimeToIso(
    Number(date[1]),
    Number(date[2]),
    Number(date[3]),
    Number(time?.[1] ?? 17),
    Number(time?.[2] ?? 0),
  )
  if (!startAtIso) return null

  const castAt = lines.findIndex((l) => l.includes('출연진'))
  const headliners = lines
    .slice(0, castAt === -1 ? undefined : castAt)
    .flatMap((l) => /['‘]([^'’]+)['’]$/.exec(l)?.[1] ?? [])
  const others: string[] = []
  for (const line of castAt === -1 ? [] : lines.slice(castAt + 1)) {
    // Le menu du site suit la liste, une fois la boîte du message refermée.
    if (/목록보기|회사소개/.test(line)) break
    others.push(...line.split('/').map((name) => name.trim()))
  }
  return { startAtIso, artistsRaw: [...headliners, ...others].filter(Boolean) }
}

async function read(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { 'user-agent': USER_AGENT },
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new Error(`mbcplus: HTTP ${res.status}`)
  return res.text()
}

async function fetchBoard(): Promise<ParsedLineup[]> {
  const [latest] = parseBoard(await read(SOURCE_URL))
  if (!latest) throw new Error('mbcplus: aucun message d’épisode reconnu')
  const post = parsePost(await read(`${BOARD.replace('{page}', 'contentView')}&seq=${latest.id}`))
  if (!post) throw new Error(`mbcplus: message ${latest.id} sans date`)
  return [
    {
      show: 'show-champion',
      episodeNumber: latest.episodeNumber,
      startAtIso: post.startAtIso,
      isHighlight: latest.isBestOf,
      artistsRaw: latest.isBestOf ? [] : post.artistsRaw,
      sourceLabel: SOURCE_LABEL,
    },
  ]
}

export const mbcPlusShowChampionSource: SourceScraper = {
  label: SOURCE_LABEL,
  sourceUrl: SOURCE_URL,
  shows: ['show-champion'],
  fetch: fetchBoard,
}
