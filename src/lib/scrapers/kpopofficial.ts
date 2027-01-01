import type { Database } from '@/types/database'
import { kstDayBounds, kstToUtcISO } from '@/lib/events/date'
import { ingestComebacks, type GroupRef, type ParsedComeback } from './comeback-ingest'
import { attribute, elementsIn, hasClass, textOf } from './html'
import type { ServiceClient } from '@/lib/supabase/service'
import { USER_AGENT } from '@/lib/user-agent'

// Matching + types vivent dans comeback-ingest (partagés avec la source
// Wikipedia) ; réexportés ici pour la compat des imports/tests existants.
export { matchGroup, matchGroups } from './comeback-ingest'
export type { GroupRef, ParsedComeback } from './comeback-ingest'

type EventStatus = Database['public']['Enums']['event_status']

interface ScrapeResult {
  matched: number
  inserted: number
  skipped: number
  /** Sorties déjà connues qui ont reçu leur heure, leur nom ou une nouvelle date. */
  upgraded: number
  // Observabilité : un `continue` silencieux sur !res.ok masquait la mort
  // de la source (404, changement de domaine). On remonte tout à la route.
  pagesTried: number
  pagesFetched: number
  parsed: number
  fetchErrors: string[]
}

const MONTHS: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
}

const MONTH_SLUGS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]

// Le span artiste : ni mois, ni nombre (jour/vues), ni date KST, ni ligne "type – nom" / "Title – ...".
function pickArtist(metas: readonly string[]): string | null {
  for (const m of metas) {
    if (!m) continue
    if (/kst/i.test(m)) continue
    if (/^\d[\d,]*$/.test(m)) continue
    if (/–\s|^\s*title/i.test(m)) continue
    if (m.toLowerCase() in MONTHS) continue
    return m
  }
  return null
}

// La ligne date commence par un nom de mois connu + un jour (avec ou sans heure KST).
function pickDateMeta(metas: readonly string[]): string | null {
  return (
    metas.find((m) => {
      const w = /^([A-Za-z]+)\s+\d{1,2}\b/.exec(m)
      return w !== null && w[1].toLowerCase() in MONTHS
    }) ?? null
  )
}

function titleYear(title: string): number | null {
  const m = /\((\d{4})\)\s*$/.exec(title)
  return m ? Number(m[1]) : null
}

// "January 11, 2027 · Monday · 6 PM KST" → { startAt, status }. Heure absente →
// tentative. L'année AFFICHÉE prime : une sortie de janvier listée sur la page de
// décembre, sans « (2027) » au titre, était datée un an trop tôt. `fallbackYear`
// ne sert qu'au format sans année ("May 4 (Mon) · 6 PM KST").
function parseDate(
  dateMeta: string,
  fallbackYear: number,
): { startAt: string; status: EventStatus } | null {
  const d = /^\s*([A-Za-z]+)\s+(\d{1,2})(?:,\s*(\d{4}))?/.exec(dateMeta)
  if (!d) return null
  const monthIndex = MONTHS[d[1].toLowerCase()]
  if (monthIndex === undefined) return null
  const day = Number(d[2])
  const year = d[3] ? Number(d[3]) : fallbackYear

  const t = /·\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*KST/i.exec(dateMeta)
  if (!t) return { startAt: kstToUtcISO(year, monthIndex, day), status: 'tentative' }

  let hour = Number(t[1])
  const minute = t[2] ? Number(t[2]) : 0
  const pm = /pm/i.test(t[3])
  if (pm && hour !== 12) hour += 12
  if (!pm && hour === 12) hour = 0
  return { startAt: kstToUtcISO(year, monthIndex, day, hour, minute), status: 'confirmed' }
}

/** Parse pur d'une page de kpopofficial. Tolérant : ignore les entrées incomplètes. */
export function parseComebacks(html: string, fallbackYear: number): ParsedComeback[] {
  const found = new Map<string, ParsedComeback>()

  for (const item of elementsIn(html).filter((element) => hasClass(element, 'gspbgrid_item'))) {
    const inside = elementsIn(item)
    const link = inside.find((element) => hasClass(element, 'gspbgrid_item_link'))
    const title = link && attribute(link, 'title')?.trim()
    const sourceUrl = link && attribute(link, 'href')?.trim()
    // La page générale liste aussi des concerts (`/event/…`) et les pages des autres mois.
    if (!title || !sourceUrl?.includes('/album/')) continue

    const metas = inside
      .filter((element) => hasClass(element, 'gspb_meta_value'))
      .map((element) => textOf(element).trim())

    // L'artiste fiable est le titre dynamique Greenshift (`.gspb-dynamic-title-element`).
    // Sur le DOM réel 2026-06, beaucoup d'items (carrousel + éditions JP) n'ont
    // PLUS d'artiste en `gspb_meta_value` : `pickArtist` y renvoyait soit rien,
    // soit une valeur parasite (type d'album, date « JST ») qui ne matchait aucun
    // groupe → comebacks silencieusement manqués, couverture dégradée (pas une
    // panne totale : la grille classique passait encore). On lit donc le titre
    // dynamique en priorité, fallback meta pour les items legacy / fixtures
    // synthétiques. Strictement non régressif et sans risque de donnée corrompue :
    // ingestComebacks ne crée un event que si matchGroups matche l'artiste.
    const heading = inside.find((element) => hasClass(element, 'gspb-dynamic-title-element'))
    const artist = (heading && textOf(heading).trim()) || pickArtist(metas)
    const dateMeta = pickDateMeta(metas)
    if (!artist || !dateMeta) continue

    const parsed = parseDate(dateMeta, titleYear(title) ?? fallbackYear)
    if (!parsed) {
      console.warn(`kpopofficial: date illisible pour "${title}": "${dateMeta}"`)
      continue
    }
    // La même sortie revient d'un onglet à l'autre, parfois sans son heure : on garde la
    // première, sauf si une autre est plus précise.
    const known = found.get(sourceUrl)
    if (known && (known.status === 'confirmed' || parsed.status === 'tentative')) continue

    const image = inside.find(({ tagName }) => tagName === 'img')
    const imageUrl =
      (image && (attribute(image, 'data-orig-file') || attribute(image, 'src'))) || null
    found.set(sourceUrl, {
      artist,
      title,
      sourceUrl,
      startAt: parsed.startAt,
      status: parsed.status,
      imageUrl,
    })
  }

  return [...found.values()]
}

/** Tout ce qui est annoncé, quel que soit le mois. */
const UPCOMING_URL = 'https://kpopofficial.com/kpop-comebacks/'

/**
 * La page générale d'abord. Celle d'un mois n'est parfois créée qu'après le 1er : le 1er janvier
 * 2027, ni janvier ni février n'existaient, et ONF n'a pas reçu son heure, pourtant annoncée.
 */
function pagesToRead(now: Date): { url: string; year: number; onlyAhead: boolean }[] {
  const months = [0, 1].map((offset) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1))
    const year = d.getUTCFullYear()
    const slug = MONTH_SLUGS[d.getUTCMonth()]
    return {
      url: `https://kpopofficial.com/kpop-comeback-schedule-${slug}-${year}/`,
      year,
      onlyAhead: false,
    }
  })
  // Elle montre aussi les sorties des mois passés : les pages des mois les ont déjà données.
  return [{ url: UPCOMING_URL, year: now.getUTCFullYear(), onlyAhead: true }, ...months]
}

export async function scrapeComebacks(
  source: { id: string },
  groups: readonly GroupRef[],
  supabase: ServiceClient,
  now: Date = new Date(),
): Promise<ScrapeResult> {
  let matched = 0
  let inserted = 0
  let skipped = 0
  let upgraded = 0
  let pagesTried = 0
  let pagesFetched = 0
  let parsed = 0
  const fetchErrors: string[] = []
  const today = kstDayBounds(now.toISOString()).from

  for (const page of pagesToRead(now)) {
    pagesTried++
    const res = await fetch(page.url, {
      headers: { 'user-agent': USER_AGENT },
    })
    if (!res.ok) {
      // Un mois peut ne pas avoir encore sa page (404) ; la route fait le tri :
      // aucune page lue, c'est une panne.
      fetchErrors.push(`${page.url} → HTTP ${res.status}`)
      continue
    }
    pagesFetched++

    const entries = parseComebacks(await res.text(), page.year).filter(
      ({ startAt }) => !page.onlyAhead || startAt >= today,
    )
    parsed += entries.length
    const r = await ingestComebacks(entries, source.id, groups, supabase, {
      crossSourceDedupeDays: 3,
    })
    matched += r.matched
    inserted += r.inserted
    skipped += r.skipped
    upgraded += r.upgraded
  }

  // SCRAPING.md §1 : last_scraped_at = dernier run AYANT RÉCOLTÉ quelque chose
  // (au moins une page fetchée). Un run à 0 page OK ne doit pas rafraîchir le
  // signal de fraîcheur — c'est lui qui permet de détecter une source morte.
  if (pagesFetched > 0) {
    await supabase
      .from('sources')
      .update({ last_scraped_at: new Date().toISOString() })
      .eq('id', source.id)
  }

  return { matched, inserted, skipped, upgraded, pagesTried, pagesFetched, parsed, fetchErrors }
}
