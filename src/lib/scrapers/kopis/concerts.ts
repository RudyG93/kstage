import { kstDayKey, kstToUtcISO } from '@/lib/events/date'
import type { ServiceClient } from '@/lib/supabase/service'
import type { Database } from '@/types/database'
import { fetchDetail, fetchShows, showPageUrl, type Show, type ShowDetail } from './client'
import { bestTicketUrl, koreanCity, venueName } from './places'
import { groupOfDuo, judge, mentions, showName, type Act } from './recognize'
import { fetchAllRows } from '@/lib/supabase/paginate'

/** Six mois : au-delà, les billetteries coréennes n'annoncent presque rien. */
const DAYS_AHEAD = 186
/** Plus long, ce n'est pas un concert mais une série : « The entry to Jazz », deux ans. */
const MAX_NIGHTS = 14
/** Au-delà, ce n'est plus une fiche qui manque : c'est KOPIS qui est en panne. */
const MAX_UNREAD = 5
const DAY_MS = 86_400_000

type EventInsert = Database['public']['Tables']['events']['Insert']
type Listing = EventInsert & { source_url: string; start_at: string; end_at: string }

export interface KopisResult {
  /** Concerts lus en Corée, tous artistes confondus. */
  shows: number
  matched: number
  inserted: string[]
  updated: number
  hidden: number
  /** Concerts déjà connus qui ont trouvé leur page de billets. */
  tickets: string[]
  /** Un nom à nous, sans preuve que ce soit lui. Jamais publié. */
  doubtful: string[]
  /** Concerts dont la fiche n'a pas répondu. Ils restent comme ils étaient, jusqu'à demain. */
  unread: string[]
}

/** Jour civil → minuit KST, la convention des « dates pures » (cf. `eventZone`). */
function dayToIso(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return kstToUtcISO(y, m - 1, d)
}

function toListing(
  show: Show,
  detail: ShowDetail,
  act: Act,
  city: string,
  owner: Act = act,
): Listing {
  return {
    group_id: owner.id,
    type: 'concert',
    status: 'confirmed',
    title: `${city} — ${showName(show.title, act)}`,
    start_at: dayToIso(show.firstDay),
    end_at: dayToIso(show.lastDay),
    venue: venueName(detail.venue || show.venue),
    city,
    country: 'South Korea',
    source_url: showPageUrl(show.id),
    ticket_url: bestTicketUrl(detail.ticketUrls),
  }
}

/** Les concerts en Corée de nos artistes, d'après KOPIS. Le wiki garde la priorité. */
export async function scrapeKopis(
  supabase: ServiceClient,
  key: string,
  now: Date = new Date(),
): Promise<KopisResult> {
  const { data: source, error: sourceError } = await supabase
    .from('sources')
    .select('id')
    .eq('type', 'kopis')
    .single()
  if (sourceError) throw new Error(`source KOPIS : ${sourceError.message}`)
  const groups = await fetchAllRows((from, to) =>
    supabase
      .from('groups')
      .select('id, name, name_aliases, is_solo, members(stage_name, real_name)')
      .is('part_of', null)
      .order('id')
      .range(from, to),
  )
  const acts: Act[] = groups.map((g) => ({ ...g, name_aliases: g.name_aliases ?? [] }))

  const today = kstDayKey(now.toISOString())
  const shows = await fetchShows(key, today, DAYS_AHEAD)
  // Il y a toujours un concert en Corée ce mois-ci : une liste vide est une panne.
  if (shows.length === 0) throw new Error('KOPIS : aucun concert dans la liste')

  // Hoshi et Woozi ont chacun leur page : leur concert à deux compte une fois, chez Seventeen.
  const listings = new Map<string, Listing>()
  const doubtful: string[] = []
  const unread: Show[] = []
  for (const show of shows) {
    const nights = (Date.parse(show.lastDay) - Date.parse(show.firstDay)) / DAY_MS + 1
    const city = koreanCity(show.title, show.area, show.venue)
    if (!city || show.lastDay < today || !(nights <= MAX_NIGHTS)) continue
    const named = acts.filter((act) => mentions(show.title, act))
    if (named.length === 0) continue
    const detail = await fetchDetail(key, show.id).catch(() => null)
    if (!detail) {
      unread.push(show)
      if (unread.length > MAX_UNREAD) throw new Error(`KOPIS : ${unread.length} fiches muettes`)
      continue
    }
    for (const act of named) {
      if (judge(show.title, act, detail) === 'yes') {
        const owner = act.is_solo ? (groupOfDuo(show.title, acts) ?? act) : act
        listings.set(`${show.id}|${owner.id}`, toListing(show, detail, act, city, owner))
      } else {
        doubtful.push(`${act.name} ? ${show.title}`)
      }
    }
  }

  const synced = await syncListings(
    supabase,
    source.id,
    [...listings.values()],
    new Set(unread.map(({ id }) => showPageUrl(id))),
    dayToIso(today),
  )
  await supabase.from('sources').update({ last_scraped_at: now.toISOString() }).eq('id', source.id)
  return {
    shows: shows.length,
    matched: listings.size,
    doubtful,
    unread: unread.map(({ title }) => title),
    ...synced,
  }
}

/**
 * Un concert déjà connu (wiki, ou ajouté à la main) reste tel quel : KOPIS n'a
 * jamais appris le troisième soir de NCT WISH au Gocheok. Il reçoit seulement sa
 * page de billets, s'il n'en avait pas. Un concert à nous disparu de
 * KOPIS est annulé, donc masqué. Un concert masqué ne revient jamais tout seul :
 * c'est peut-être Rudy qui l'a retiré.
 */
async function syncListings(
  supabase: ServiceClient,
  sourceId: string,
  listings: readonly Listing[],
  /** Fiches sans réponse : ne rien en conclure. */
  unread: ReadonlySet<string>,
  todayIso: string,
) {
  const { data: known, error } = await supabase
    .from('events')
    .select(
      'id, group_id, source_id, source_url, title, start_at, end_at, venue, ticket_url, hidden',
    )
    .eq('type', 'concert')
    .eq('country', 'South Korea')
    .gte('end_at', todayIso)
  if (error) throw new Error(`concerts : ${error.message}`)

  const result = {
    inserted: [] as string[],
    updated: 0,
    hidden: 0,
    tickets: [] as string[],
  }
  const update = async (id: string, change: Database['public']['Tables']['events']['Update']) => {
    const { error: failed } = await supabase.from('events').update(change).eq('id', id)
    if (failed) throw new Error(`concert ${id} : ${failed.message}`)
  }

  const own = new Map(
    known.filter((e) => e.source_id === sourceId).map((e) => [`${e.source_url}|${e.group_id}`, e]),
  )
  const kept = new Set<string>()
  for (const listing of listings) {
    // Un artiste n'est pas dans deux salles le même soir : les dates suffisent.
    const elsewhere = known.filter(
      (e) =>
        !e.hidden &&
        e.source_id !== sourceId &&
        e.group_id === listing.group_id &&
        Date.parse(e.start_at) <= Date.parse(listing.end_at) &&
        Date.parse(e.end_at ?? e.start_at) >= Date.parse(listing.start_at),
    )
    if (elsewhere.length > 0) {
      for (const { id, title } of elsewhere.filter((e) => !e.ticket_url && listing.ticket_url)) {
        await update(id, { ticket_url: listing.ticket_url })
        result.tickets.push(title)
      }
      continue
    }
    const current = own.get(`${listing.source_url}|${listing.group_id}`)
    if (!current) {
      const { error: failed } = await supabase
        .from('events')
        .insert({ ...listing, source_id: sourceId })
      if (failed) throw new Error(`concert ${listing.title} : ${failed.message}`)
      result.inserted.push(listing.title)
      continue
    }
    kept.add(current.id)
    const { title, start_at, end_at, venue } = listing
    // Un lien corrigé à la main reste.
    const ticket_url = current.ticket_url ?? listing.ticket_url
    const isSame =
      current.title === title &&
      current.venue === venue &&
      current.ticket_url === ticket_url &&
      Date.parse(current.start_at) === Date.parse(start_at) &&
      Date.parse(current.end_at ?? '') === Date.parse(end_at)
    if (isSame) continue
    await update(current.id, { title, start_at, end_at, venue, ticket_url })
    result.updated++
  }

  for (const event of own.values()) {
    if (kept.has(event.id) || event.hidden || unread.has(event.source_url ?? '')) continue
    await update(event.id, { hidden: true })
    result.hidden++
  }
  return result
}
