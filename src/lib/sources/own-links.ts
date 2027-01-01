import type { ServiceClient } from '@/lib/supabase/service'
import { bearsHisName, leadsTo, loadChannels, loadPeople } from './channels'
import { channelOwners, type Channel, type Person } from './owners'

interface Artist {
  id: string
  name: string
  links: unknown
}
interface Source extends Channel {
  url: string
  subscriber_count: number | null
}

const linksOf = ({ links }: Artist) => (links ?? {}) as Record<string, string>

/**
 * Ceux dont on lit la chaîne sans que leur page y mène. MusicBrainz, d'où viennent ces liens, ne la
 * connaît pas (Rosé, DAY6), ou en donne une autre : BTS et TWICE menaient à leur chaîne japonaise,
 * TXT à un groupe de rock de 1985 (2027-01-02).
 */
export function missingOwnLinks<T extends Artist>(
  artists: readonly T[],
  sources: readonly Source[],
  people: readonly Person[],
): { artist: T; url: string }[] {
  const ownerOf = channelOwners(sources, people)
  const own = Map.groupBy(sources, ownerOf)
  const readFor = Map.groupBy(sources, ({ group_id }) => group_id)
  return artists.flatMap((artist) => {
    const [first] = (own.get(artist.id) ?? [])
      .filter(({ url }) => bearsHisName(url, artist.name))
      .toSorted((a, b) => (b.subscriber_count ?? 0) - (a.subscriber_count ?? 0))
    const link = linksOf(artist).youtube
    const isHis = link && leadsTo(link, readFor.get(artist.id) ?? [])
    return first && !isHis ? [{ artist, url: first.url }] : []
  })
}

/** Ajoute ces liens. Renvoie les noms. */
export async function linkOwnPages(supabase: ServiceClient): Promise<string[]> {
  const [artists, sources, people] = await Promise.all([
    supabase.from('groups').select('id, name, links').throwOnError(),
    loadChannels(supabase),
    loadPeople(supabase),
  ])
  const missing = missingOwnLinks(artists.data, sources, people)
  for (const { artist, url } of missing) {
    await supabase
      .from('groups')
      .update({ links: { ...linksOf(artist), youtube: url } })
      .eq('id', artist.id)
      .throwOnError()
  }
  return missing.map(({ artist }) => artist.name)
}
