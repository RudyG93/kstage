import { createServiceClient } from '@/lib/supabase/service'

interface Row {
  id: string
  title: string
  start_at: string
  country: string | null
  groups: { name: string }
}

export interface TourWithoutTickets {
  /** « NCT WISH — Into the Wish — Japan » */
  name: string
  eventIds: string[]
  cities: string[]
  firstDate: string
}

/** Une ligne par tournée et par pays : ces dates se vendent presque toujours sur la même page. */
export function byTour(rows: readonly Row[]): TourWithoutTickets[] {
  const tours = new Map<string, TourWithoutTickets>()
  for (const { id, title, start_at, country, groups } of rows) {
    // « Tokyo — Zero to All » : la ville, puis la tournée.
    const [city, ...tour] = title.split(' — ')
    const name = [groups.name, ...tour, country].filter(Boolean).join(' — ')
    const entry = tours.get(name) ?? { name, eventIds: [], cities: [], firstDate: start_at }
    entry.eventIds.push(id)
    if (!entry.cities.includes(city)) entry.cities.push(city)
    tours.set(name, entry)
  }
  return [...tours.values()]
}

/** Plus loin, la vente est rarement ouverte. */
const AHEAD_DAYS = 90

/** Les concerts à venir sans bouton « Billets », le plus proche d'abord. */
export async function getToursWithoutTickets({
  supabase = createServiceClient(),
  now = Date.now(),
  aheadDays = AHEAD_DAYS,
} = {}): Promise<TourWithoutTickets[]> {
  const { data, error } = await supabase
    .from('events')
    .select('id, title, start_at, country, groups!inner(name)')
    .eq('type', 'concert')
    .eq('hidden', false)
    .is('ticket_url', null)
    .gte('end_at', new Date(now).toISOString())
    .lte('start_at', new Date(now + aheadDays * 86_400_000).toISOString())
    .order('start_at')
  if (error) throw new Error(`concerts sans billets : ${error.message}`)
  return byTour(data)
}
