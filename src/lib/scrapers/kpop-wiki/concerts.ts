import { fetchAllRows } from '@/lib/supabase/paginate'
import { kstToUtcISO } from '@/lib/events/date'
import type { ServiceClient } from '@/lib/supabase/service'
import type { Database } from '@/types/database'
import { matchGroups, type GroupRef } from '../comeback-ingest'
import { loadSubUnits, type SubUnit } from '../sub-units'
import { announcementYears, fetchCategoryPages, wikiPageUrl, type WikiPage } from './client'
import { infoboxField, linkTargets, parseWikiDate, parseWikiTables } from './wikitext'

/**
 * Concerts et tournées, lus dans « Category:{année} concerts ». Chaque page de
 * tournée porte un tableau Date / City / Country / Venue, au même format
 * partout. Les soirs consécutifs dans la même salle font UN event (début →
 * fin) : « Tokyo Dome, 7-8 avril » est une étape, pas deux.
 */

const MAX_PAGES_PER_YEAR = 300
/** Écart maximal entre deux soirs d'une même étape (« 23, 24 et 27 mai »). */
const MAX_GAP_DAYS = 4
const DAY_MS = 86_400_000

export interface TourStop {
  artists: string[]
  tour: string
  city: string
  country: string
  venue: string | null
  /** Jours civils « YYYY-MM-DD », dans la ville du concert. */
  firstDay: string
  lastDay: string
  sourceUrl: string
}

const COUNTRY_ALIASES: Record<string, string> = {
  phillippines: 'Philippines',
  phillipines: 'Philippines',
  england: 'United Kingdom',
  scotland: 'United Kingdom',
  wales: 'United Kingdom',
  uk: 'United Kingdom',
  usa: 'United States',
  'united states of america': 'United States',
  uae: 'United Arab Emirates',
  columbia: 'Colombia',
}

/** Case vide du wiki : « TBA », « TBD » ou un simple tiret. */
const BLANK_RE = /^(?:tb[ad]|[-–—])?$/i

/** Hong Kong et Macao sont écrits tantôt « China », tantôt comme leur propre pays. */
function normalizeCountry(city: string, country: string): string {
  if (/^(hong kong|maca[uo])$/i.test(city)) return city
  return COUNTRY_ALIASES[country.toLowerCase()] ?? country
}

/**
 * Nom court d'une tournée : « ATEEZ 2027 World Tour 'Zero to All' » → « Zero to All », « XG World
 * Tour: The Core » → « The Core ». Le nom est parfois au milieu (« TWICE 'This Is For' World
 * Tour »), ou sans rien pour l'annoncer (« … Live Tour D&Estival: The 15/15 »). Sinon le titre entier.
 */
export function tourName(pageTitle: string): string {
  const quoted = /(?:^|\s)['"‘“](.+)['"’”](?=\s|$)/.exec(pageTitle)
  const afterTour = /\btour(?:\s+\d{4})?\s*[:～–-]\s*(.+?)[\s～-]*$/i.exec(pageTitle)
  const bare = /\btour\s+(?!in\b)(\D.*)$/i.exec(pageTitle)
  return (quoted?.[1] ?? afterTour?.[1] ?? bare?.[1] ?? pageTitle).trim()
}

export function parseTourStops(page: WikiPage): TourStop[] {
  const artists = linkTargets(infoboxField(page.wikitext, 'artist') ?? '')
  if (artists.length === 0) return []
  const tour = tourName(page.title)
  const url = wikiPageUrl(page.title)

  const stops: TourStop[] = []
  for (const [header, ...rows] of parseWikiTables(page.wikitext)) {
    const col = (re: RegExp) => header.findIndex((h) => re.test(h))
    const dateCol = col(/^dates?$/i)
    const cityCol = col(/^city$/i)
    const countryCol = col(/^country$/i)
    const venueCol = col(/^venue$/i)
    if (dateCol === -1 || cityCol === -1) continue

    for (const row of rows) {
      const day = parseWikiDate(row[dateCol] ?? '')
      const city = row[cityCol]
      if (!day || !city || BLANK_RE.test(city)) continue
      const rawVenue = row[venueCol] ?? ''
      const venue = BLANK_RE.test(rawVenue) ? null : rawVenue

      const previous = stops.at(-1)
      const gap = previous ? (Date.parse(day) - Date.parse(previous.lastDay)) / DAY_MS : Infinity
      if (previous?.city === city && previous.venue === venue && gap >= 0 && gap <= MAX_GAP_DAYS) {
        previous.lastDay = day
        continue
      }
      stops.push({
        artists,
        tour,
        city,
        country: normalizeCountry(city, row[countryCol] || city),
        venue,
        firstDay: day,
        lastDay: day,
        sourceUrl: `${url}#${day}_${city.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-')}`,
      })
    }
  }
  return stops
}

/** Jour civil → minuit KST, la convention des « dates pures » (cf. `eventZone`). */
function dayToIso(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return kstToUtcISO(y, m - 1, d)
}

type EventInsert = Database['public']['Tables']['events']['Insert']

/** Chez qui ranger cette étape. Une sous-unité, reconnue à sa page : chez son groupe, sous son nom. */
function hostsOf(
  { artists }: TourStop,
  groups: readonly GroupRef[],
  units: readonly SubUnit[],
): { group: GroupRef; unit: string | null }[] {
  return artists.flatMap((artist) => {
    const unit = units.find(({ wiki_page }) => wiki_page === artist)
    const main = unit && groups.find(({ id }) => id === unit.main)
    const hosts = main ? [main] : matchGroups(artist, groups)
    return hosts.map((group) => ({ group, unit: main ? unit.name : null }))
  })
}

export async function scrapeWikiConcerts(
  source: { id: string },
  groups: readonly GroupRef[],
  supabase: ServiceClient,
  now: Date = new Date(),
) {
  const fetchErrors: string[] = []
  const pagesByTitle = new Map<string, WikiPage>()
  for (const year of announcementYears(now)) {
    const { pages, error } = await fetchCategoryPages(`${year} concerts`, MAX_PAGES_PER_YEAR)
    if (error) fetchErrors.push(error)
    for (const p of pages) pagesByTitle.set(p.title, p) // une tournée à cheval est dans les deux
  }

  const stops = [...pagesByTitle.values()].flatMap(parseTourStops)
  const units = await loadSubUnits(supabase)
  const nowIso = now.toISOString()
  const rows = new Map<string, EventInsert>()
  /** Leurs tournées ne vont à personne : artistes absents du site, ou mal reconnus. */
  const strangers = new Set<string>()
  for (const stop of stops) {
    if (dayToIso(stop.firstDay) < nowIso) continue
    const hosts = hostsOf(stop, groups, units)
    if (hosts.length === 0) strangers.add(stop.artists.join(', '))
    for (const { group, unit } of hosts) {
      rows.set(`${stop.sourceUrl}|${group.id}`, {
        group_id: group.id,
        source_id: source.id,
        source_url: stop.sourceUrl,
        type: 'concert',
        title: `${stop.city} — ${stop.tour}${unit ? ` (${unit})` : ''}`,
        start_at: dayToIso(stop.firstDay),
        end_at: dayToIso(stop.lastDay),
        status: 'confirmed',
        venue: stop.venue,
        city: stop.city,
        country: stop.country,
      })
    }
  }

  const summary = await syncConcerts(
    supabase,
    source.id,
    rows,
    units,
    nowIso,
    fetchErrors.length === 0,
  )
  if (pagesByTitle.size > 0) {
    await supabase.from('sources').update({ last_scraped_at: nowIso }).eq('id', source.id)
  }
  return {
    parsed: stops.length,
    matched: rows.size,
    strangers: [...strangers],
    ...summary,
    pagesFetched: pagesByTitle.size,
    fetchErrors,
  }
}

/**
 * Aligne les concerts À VENIR de cette source sur le wiki : ajoute, met à jour
 * la salle ou le dernier soir, et masque ce qui a disparu (annulé ou déplacé).
 * Une étape déplacée garde sa page de billets. Un concert ajouté à la main, ou
 * venu de KOPIS, cède sa place le jour où le wiki le connaît.
 * Rien n'est masqué si une lecture a échoué : page absente ≠ concert annulé.
 */
async function syncConcerts(
  supabase: ServiceClient,
  sourceId: string,
  wanted: ReadonlyMap<string, EventInsert>,
  units: readonly SubUnit[],
  nowIso: string,
  readComplete: boolean,
) {
  const existing = await fetchAllRows((from, to) =>
    supabase
      .from('events')
      .select('id, group_id, source_url, title, end_at, venue, hidden, ticket_url')
      .eq('source_id', sourceId)
      .gte('start_at', nowIso)
      .order('id')
      .range(from, to),
  )
  const byKey = new Map(existing.map((e) => [`${e.source_url}|${e.group_id}`, e]))
  // La date est dans l'adresse : un soir ajouté avant les autres fait une nouvelle ligne.
  const tickets = new Map(
    existing.flatMap((e) =>
      e.ticket_url ? [[`${e.title}|${e.group_id}`, e.ticket_url] as const] : [],
    ),
  )

  const { data: fromOthers, error: othersError } = await supabase
    .from('events')
    .select('id, group_id, title, city, start_at, end_at, ticket_url')
    .eq('type', 'concert')
    .eq('hidden', false)
    .or(`source_id.is.null,source_id.neq.${sourceId}`)
    .gte('start_at', nowIso)
  if (othersError) throw new Error(`concerts des autres sources : ${othersError.message}`)
  const unitIn = (title: string) => units.find(({ name }) => title.endsWith(`(${name})`))
  // Un artiste n'est pas dans deux villes le même soir : les dates suffisent. EXO et EXO-KASE, si.
  const sameNights = (row: EventInsert) =>
    (fromOthers ?? []).filter(
      (e) =>
        e.group_id === row.group_id &&
        (e.city === row.city || unitIn(e.title) === unitIn(row.title)) &&
        Date.parse(e.start_at) <= Date.parse(row.end_at ?? row.start_at) &&
        Date.parse(e.end_at ?? e.start_at) >= Date.parse(row.start_at),
    )
  const replaced = new Set<string>()

  const toInsert: EventInsert[] = []
  let updated = 0
  for (const [key, row] of wanted) {
    const current = byKey.get(key)
    const doubles = sameNights(row)
    for (const { id } of doubles) replaced.add(id)
    if (!current) {
      const ticket_url =
        tickets.get(`${row.title}|${row.group_id}`) ??
        doubles.find((e) => e.ticket_url)?.ticket_url ??
        null
      toInsert.push({ ...row, ticket_url })
      continue
    }
    const sameEnd = Date.parse(current.end_at ?? '') === Date.parse(row.end_at ?? '')
    if (sameEnd && current.venue === row.venue && current.title === row.title && !current.hidden)
      continue
    const { error: upErr } = await supabase
      .from('events')
      .update({ title: row.title, end_at: row.end_at, venue: row.venue, hidden: false })
      .eq('id', current.id)
    if (upErr) console.error(`concert ${current.id} : ${upErr.message}`)
    else updated++
  }

  let inserted = 0
  for (let i = 0; i < toInsert.length; i += 100) {
    const batch = toInsert.slice(i, i + 100)
    const { error: insErr } = await supabase.from('events').insert(batch)
    if (insErr) throw new Error(`concerts, insertion : ${insErr.message}`)
    inserted += batch.length
  }

  const gone = [...byKey].filter(([key, e]) => !wanted.has(key) && !e.hidden).map(([, e]) => e.id)
  const hide = [...(readComplete && wanted.size > 0 ? gone : []), ...replaced]
  if (hide.length > 0) {
    await supabase.from('events').update({ hidden: true }).in('id', hide)
  }
  return { inserted, updated, hidden: hide.length }
}
