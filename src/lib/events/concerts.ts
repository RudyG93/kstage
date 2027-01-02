import { sharedCache } from '@/lib/cache'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { createPublicClient } from '@/lib/supabase/public'

/**
 * Concerts à venir, l'étape en cours comprise. Leur date est une DATE PURE (le
 * jour civil dans la ville du concert), rangée à minuit KST comme les
 * anniversaires : on la relit donc toujours en KST.
 */
export async function getUpcomingConcerts({ groupId }: { groupId?: string } = {}) {
  return groupId ? loadConcerts(groupId) : everyConcert()
}

/** La même liste pour tous, et 45 Ko : lue une fois par heure, ou après un robot. */
const everyConcert = sharedCache(async () => loadConcerts(), ['upcoming-concerts'], {
  revalidate: 3600,
  tags: ['events', 'groups'],
})

async function loadConcerts(groupId?: string) {
  const supabase = createPublicClient()
  const yesterday = new Date(Date.now() - 86_400_000).toISOString()
  const concerts = await fetchAllRows((from, to) => {
    const query = supabase
      .from('events')
      .select(
        'id, group_id, title, start_at, end_at, venue, city, country, source_url, ticket_url, groups!inner(slug, artist_slug, name, image_url)',
      )
      .eq('type', 'concert')
      .eq('hidden', false)
      .gte('end_at', yesterday)
    // Sans groupe demandé, la liste est générale : pas d'artiste discret.
    return (groupId ? query.eq('group_id', groupId) : query.eq('groups.discreet', false))
      .order('start_at')
      .order('id')
      .range(from, to)
  })
  return together(concerts)
}

interface OneAct {
  id: string
  title: string
  start_at: string
  venue: string | null
  group_id: string
  groups: { slug: string; artist_slug: string | null; name: string; image_url: string | null }
}

/**
 * Pur. Un concert à plusieurs est rangé chez chacun : la liste générale écrivait quatre fois « RBW
 * Family Concert » (2027-01-02). Il y compte une fois, avec tous ses artistes. Même salle
 * exigée : « Tokyo — Fan Meeting », le même soir, peut être deux soirées.
 */
export function together<C extends OneAct>(
  concerts: readonly C[],
): (C & { acts: (C['groups'] & { group_id: string })[] })[] {
  const shows = Map.groupBy(concerts, ({ id, title, start_at, venue }) =>
    venue ? JSON.stringify([title, start_at, venue]) : id,
  )
  return [...shows.values()].map((same) => ({
    ...same[0],
    acts: same.map(({ group_id, groups }) => ({ ...groups, group_id })),
  }))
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
