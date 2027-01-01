import { normalize } from '@/lib/scrapers/group-match'
import type { ServiceClient } from '@/lib/supabase/service'
import { loadChannels, loadPeople } from './channels'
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

/** « @jennierubyjane » porte son nom. Pas « @loonatheworld », où Heejin a chanté avant ARTMS. */
const bearsHisName = (url: string, name: string) =>
  normalize(/@([^/?]+)/.exec(url)?.[1] ?? '').includes(normalize(name))

/**
 * Ceux dont on lit la chaîne sans que leur page y mène : Rosé, DAY6, Kep1er. MusicBrainz, d'où
 * viennent les autres liens, ne la connaît pas.
 */
export function missingOwnLinks<T extends Artist>(
  artists: readonly T[],
  sources: readonly Source[],
  people: readonly Person[],
): { artist: T; url: string }[] {
  const ownerOf = channelOwners(sources, people)
  const own = Map.groupBy(sources, ownerOf)
  return artists.flatMap((artist) => {
    const [first] = (own.get(artist.id) ?? [])
      .filter(({ url }) => bearsHisName(url, artist.name))
      .toSorted((a, b) => (b.subscriber_count ?? 0) - (a.subscriber_count ?? 0))
    return first && !linksOf(artist).youtube ? [{ artist, url: first.url }] : []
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
