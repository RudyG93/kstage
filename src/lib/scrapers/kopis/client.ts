/**
 * KOPIS, le registre public des spectacles en Corée (kopis.or.kr) : ce que les
 * billetteries lui déclarent, avec leurs liens. Clé gratuite, une par personne.
 * La clé passe dans l'adresse : ne jamais écrire une adresse dans un journal.
 */
import { USER_AGENT } from '@/lib/user-agent'
import { decodeHtmlEntities } from '../html-entities'

const API = 'https://www.kopis.or.kr/openApi/restful/pblprfr'
/** Musique populaire. Les comédies musicales et le classique ont leurs propres genres. */
const GENRE = 'CCCD'
/** Leur maximum pour une demande. */
const WINDOW_DAYS = 31
const PAGE_SIZE = 100
const MAX_PAGES = 10
const PAUSE_MS = 150
const DAY_MS = 86_400_000

export interface Show {
  id: string
  /** « ATEEZ WORLD TOUR: ZERO TO ALL [인천] » */
  title: string
  /** Jours civils « YYYY-MM-DD », en Corée. */
  firstDay: string
  lastDay: string
  venue: string
  /** « 서울특별시 ». Vide pour un concert vendu en Corée et joué ailleurs. */
  area: string
}

export interface ShowDetail {
  /** La salle précise, entre parenthèses : « 올림픽공원 (KSPO DOME(체조경기장)) ». */
  venue: string
  /** Les vrais noms, en coréen. Souvent vide, coupé après sept (`castIsCut`). */
  cast: string[]
  castIsCut: boolean
  ticketUrls: string[]
}

const field = (xml: string, name: string): string => {
  const value = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml)?.[1] ?? ''
  return decodeHtmlEntities(value).replace(/\s+/g, ' ').trim()
}
const toDay = (dotted: string) => dotted.replaceAll('.', '-')

/** Lève sur leur message d'erreur : une clé refusée répond 200. */
function assertAnswer(xml: string): void {
  const refusal = field(xml, 'errmsg')
  if (refusal) throw new Error(`KOPIS : ${refusal}`)
  if (!xml.includes('<dbs')) throw new Error('KOPIS : réponse illisible')
}

function parseShows(xml: string): Show[] {
  assertAnswer(xml)
  return [...xml.matchAll(/<db>([\s\S]*?)<\/db>/g)].map(([, db]) => ({
    id: field(db, 'mt20id'),
    title: field(db, 'prfnm'),
    firstDay: toDay(field(db, 'prfpdfrom')),
    lastDay: toDay(field(db, 'prfpdto')),
    venue: field(db, 'fcltynm'),
    area: field(db, 'area'),
  }))
}

function parseDetail(xml: string): ShowDetail {
  assertAnswer(xml)
  const cast = field(xml, 'prfcast')
  return {
    venue: field(xml, 'fcltynm'),
    cast: cast
      .replace(/\s*등$/, '')
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean),
    castIsCut: /\s등$/.test(cast),
    ticketUrls: [...xml.matchAll(/<relateurl>([\s\S]*?)<\/relateurl>/g)].map(([, url]) =>
      decodeHtmlEntities(url).trim(),
    ),
  }
}

async function ask(path: string, key: string, params: Record<string, string> = {}) {
  const query = new URLSearchParams({ service: key, ...params })
  const res = await fetch(`${API}${path}?${query}`, {
    headers: { 'user-agent': USER_AGENT },
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new Error(`KOPIS répond ${res.status}`)
  await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
  return res.text()
}

const compactDay = (ms: number) => new Date(ms).toISOString().slice(0, 10).replaceAll('-', '')

/** Tous les concerts entre ces deux jours. Lève si une seule page manque : absent ≠ annulé. */
export async function fetchShows(key: string, fromDay: string, days: number): Promise<Show[]> {
  const shows = new Map<string, Show>()
  const start = Date.parse(fromDay)
  for (let day = 0; day < days; day += WINDOW_DAYS) {
    for (let page = 1; page <= MAX_PAGES; page++) {
      const batch = parseShows(
        await ask('', key, {
          stdate: compactDay(start + day * DAY_MS),
          eddate: compactDay(start + (day + WINDOW_DAYS - 1) * DAY_MS),
          cpage: String(page),
          rows: String(PAGE_SIZE),
          shcate: GENRE,
        }),
      )
      for (const show of batch) shows.set(show.id, show)
      if (batch.length < PAGE_SIZE) break
    }
  }
  return [...shows.values()]
}

export async function fetchDetail(key: string, id: string): Promise<ShowDetail> {
  return parseDetail(await ask(`/${id}`, key))
}

/** La page de l'annonce, pour qui veut vérifier. */
export const showPageUrl = (id: string) =>
  `https://www.kopis.or.kr/por/db/pblprfr/pblprfrView.do?menuId=MNU_00020&mt20Id=${id}`
