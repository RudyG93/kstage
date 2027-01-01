import { createClient } from '@/lib/supabase/server'

/**
 * Concerts à venir, l'étape en cours comprise. Leur date est une DATE PURE (le
 * jour civil dans la ville du concert), rangée à minuit KST comme les
 * anniversaires : on la relit donc toujours en KST.
 */
export async function getUpcomingConcerts({ groupId }: { groupId?: string } = {}) {
  const supabase = await createClient()
  let query = supabase
    .from('events')
    .select(
      'id, group_id, title, start_at, end_at, venue, city, country, source_url, ticket_url, groups!inner(slug, artist_slug, name, image_url)',
    )
    .eq('type', 'concert')
    .eq('hidden', false)
    .gte('end_at', new Date(Date.now() - 86_400_000).toISOString())
    .order('start_at', { ascending: true })
    .limit(1000)
  // Sans groupe demandé, la liste est générale : pas d'artiste discret.
  query = groupId ? query.eq('group_id', groupId) : query.eq('groups.discreet', false)
  const { data, error } = await query
  if (error) throw error
  return data ?? []
}

export type Concert = Awaited<ReturnType<typeof getUpcomingConcerts>>[number]

export interface Country {
  slug: string
  name: string
  count: number
}

/**
 * La salle sur Google Maps. Sans salle annoncée, pas de lien : toute une ville
 * n'est pas une adresse.
 */
export function mapsUrl({
  venue,
  city,
  country,
}: Pick<Concert, 'venue' | 'city' | 'country'>): string | null {
  if (!venue) return null
  const query = [...new Set([venue, city, country])].filter(Boolean).join(', ')
  return `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query })}`
}

/** « United States » → « united-states ». */
export function countrySlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
}

/** Pays présents, celui qui a le plus de dates d'abord. */
export function countriesOf(concerts: readonly Pick<Concert, 'country'>[]): Country[] {
  const counts = new Map<string, number>()
  for (const { country } of concerts) {
    if (country) counts.set(country, (counts.get(country) ?? 0) + 1)
  }
  return [...counts]
    .map(([name, count]) => ({ slug: countrySlug(name), name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}
