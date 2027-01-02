import { findChannel, resolveChannelsBatch } from '@/lib/scrapers/youtube'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'
import { bearsHisName, channelUrl, leadsTo, loadChannels, loadPeople, plainUrl } from './channels'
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

const linksOf = ({ links }: Pick<Artist, 'links'>) => (links ?? {}) as Record<string, string>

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
    const url = first?.channel_id ? channelUrl(first.channel_id) : first?.url
    return url && !isHis ? [{ artist, url }] : []
  })
}

/** Ajoute ces liens. Renvoie les noms. */
export async function linkOwnPages(supabase: ServiceClient): Promise<string[]> {
  const [artists, sources, people] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase.from('groups').select('id, name, links').order('id').range(from, to),
    ),
    loadChannels(supabase),
    loadPeople(supabase),
  ])
  const missing = missingOwnLinks(artists, sources, people)
  for (const { artist, url } of missing) {
    await supabase
      .from('groups')
      .update({ links: { ...linksOf(artist), youtube: url } })
      .eq('id', artist.id)
      .throwOnError()
  }
  return missing.map(({ artist }) => artist.name)
}

/**
 * Chaque lien prend le numéro de sa chaîne, et une chaîne disparue n'est plus montrée. Jini, Woochan,
 * Park Woo Jin et cinq autres menaient à une page morte : ils avaient changé de @ (2027-01-02).
 * Renvoie les liens retirés.
 */
export async function settleChannelLinks(
  supabase: ServiceClient,
  apiKey: string,
  { batch = resolveChannelsBatch, find = findChannel } = {},
): Promise<string[]> {
  const [groups, members, sources] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase.from('groups').select('id, links').order('id').range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase.from('members').select('id, links').order('id').range(from, to),
    ),
    loadChannels(supabase),
  ])
  const linked = [
    ...groups.map((row) => ({ ...row, table: 'groups' as const })),
    ...members.map((row) => ({ ...row, table: 'members' as const })),
  ].filter((row) => linksOf(row).youtube)

  const numberIn = (url: string) =>
    /\/channel\/(UC[\w-]+)/.exec(url)?.[1] ??
    sources.find((source) => source.channel_id && plainUrl(source.url) === plainUrl(url))
      ?.channel_id
  const { channels } = await batch(
    linked.flatMap((row) => numberIn(linksOf(row).youtube) ?? []),
    apiKey,
  )
  // Pas une seule chaîne : c'est YouTube qui ne répond pas.
  if (channels.size === 0) return []

  const gone: string[] = []
  for (const row of linked) {
    const { youtube, ...others } = linksOf(row)
    const number = numberIn(youtube)
    const found = number
      ? channels.has(number)
        ? number
        : null
      : await find(youtube, apiKey).catch(() => undefined)
    // Pas de réponse pour celle-ci : on reverra demain.
    if (found === undefined || (found && channelUrl(found) === youtube)) continue
    if (!found) gone.push(youtube)
    await supabase
      .from(row.table)
      .update({ links: found ? { ...others, youtube: channelUrl(found) } : others })
      .eq('id', row.id)
      .throwOnError()
  }
  return gone
}
