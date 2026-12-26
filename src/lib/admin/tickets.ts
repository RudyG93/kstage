import { createServiceClient } from '@/lib/supabase/service'

interface Row {
  id: string
  title: string
  start_at: string
  groups: { name: string }
}

export interface TourWithoutTickets {
  /** « NCT WISH — Into the Wish » */
  name: string
  eventIds: string[]
  cities: string[]
  firstDate: string
}

/** Une ligne par tournée : ses dates se vendent presque toujours sur la même page. */
export function byTour(rows: readonly Row[]): TourWithoutTickets[] {
  const tours = new Map<string, TourWithoutTickets>()
  for (const { id, title, start_at, groups } of rows) {
    // « Tokyo — Zero to All » : la ville, puis la tournée.
    const [city, ...tour] = title.split(' — ')
    const name = [groups.name, ...tour].join(' — ')
    const entry = tours.get(name) ?? { name, eventIds: [], cities: [], firstDate: start_at }
    entry.eventIds.push(id)
    if (!entry.cities.includes(city)) entry.cities.push(city)
    tours.set(name, entry)
  }
  return [...tours.values()]
}

/** Les concerts à venir au Japon qui n'ont pas de bouton « Billets », le plus proche d'abord. */
export async function getToursWithoutTickets(): Promise<TourWithoutTickets[]> {
  const { data, error } = await createServiceClient()
    .from('events')
    .select('id, title, start_at, groups!inner(name)')
    .eq('type', 'concert')
    .eq('country', 'Japan')
    .eq('hidden', false)
    .is('ticket_url', null)
    .gte('end_at', new Date().toISOString())
    .order('start_at')
  if (error) throw new Error(`concerts sans billets : ${error.message}`)
  return byTour(data)
}
