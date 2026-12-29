import { loadHomeGroups } from '@/lib/members/homes'
import type { ServiceClient } from '@/lib/supabase/service'
import { agenciesOf } from './label-channels'

interface Artist {
  id: string
  name: string
  agency: string | null
  is_solo: boolean
  links: unknown
}
interface Source {
  group_id: string | null
  channel_id: string | null
  url: string
}
interface Channel {
  type: 'youtube_api'
  name: string
  url: string
  channel_id: string | null
  group_id: string
}

const sameUrl = (url: string) =>
  url
    .toLowerCase()
    .replace(/^https?:\/\/(?:www\.)?/, '')
    .replace(/\/+$/, '')

/**
 * Les chaînes où sortent les clips d'un soliste : la sienne, et celles de son groupe tant qu'ils
 * ont la même agence. « Hertz » de Moon Byul est sur la chaîne de Mamamoo ; Wonho, lui, a
 * quitté Starship. Sans elles, sa page montrait ses anciens clips et n'aurait pas eu les suivants.
 */
export function missingSoloChannels(
  artists: readonly Artist[],
  homes: ReadonlyMap<string, readonly { id: string }[]>,
  sources: readonly Source[],
): Channel[] {
  const byId = new Map(artists.map((artist) => [artist.id, artist]))
  const sourcesOf = Map.groupBy(sources, ({ group_id }) => group_id)
  const lower = (artist: Artist) => agenciesOf(artist).map((agency) => agency.toLowerCase())

  return artists.flatMap((artist): Channel[] => {
    if (!artist.is_solo) return []
    const known = sourcesOf.get(artist.id) ?? []
    const isKnown = ({ url, channel_id }: Pick<Source, 'url' | 'channel_id'>) =>
      known.some(
        (source) =>
          sameUrl(source.url) === sameUrl(url) ||
          (channel_id !== null && source.channel_id === channel_id) ||
          (source.channel_id !== null && url.includes(source.channel_id)),
      )
    const agencies = new Set(lower(artist))
    const ofHisGroups = (homes.get(artist.id) ?? [])
      .flatMap(({ id }) => byId.get(id) ?? [])
      .filter((home) => lower(home).some((agency) => agencies.has(agency)))
      .flatMap((home) =>
        (sourcesOf.get(home.id) ?? []).map(({ url, channel_id }) => ({
          url,
          channel_id,
          from: home.name,
        })),
      )
    const own = (artist.links as { youtube?: string } | null)?.youtube
    const all = [...(own ? [{ url: own, channel_id: null, from: 'YouTube' }] : []), ...ofHisGroups]
    // Deux de ses groupes peuvent partager la chaîne de l'agence.
    const added = new Map(all.filter((c) => !isKnown(c)).map((c) => [c.channel_id ?? c.url, c]))
    return [...added.values()].map(({ url, channel_id, from }) => ({
      type: 'youtube_api',
      name: `${artist.name} — ${from}`,
      url,
      channel_id,
      group_id: artist.id,
    }))
  })
}

/** Relie chaque soliste à ses chaînes. Renvoie ce qui a été ajouté. */
export async function linkSoloChannels(supabase: ServiceClient): Promise<string[]> {
  const [homes, artists, sources] = await Promise.all([
    loadHomeGroups(supabase),
    supabase.from('groups').select('id, name, agency, is_solo, links').is('part_of', null),
    supabase.from('sources').select('group_id, channel_id, url').eq('type', 'youtube_api'),
  ])
  const error = artists.error ?? sources.error
  if (error) throw new Error(`chaînes des solistes : ${error.message}`)

  const missing = missingSoloChannels(artists.data ?? [], homes, sources.data ?? [])
  if (missing.length === 0) return []
  const { error: failed } = await supabase.from('sources').insert(missing)
  if (failed) throw new Error(`chaînes des solistes : ${failed.message}`)
  return missing.map(({ name }) => name)
}
