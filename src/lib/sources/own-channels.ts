import { loadHomeGroups } from '@/lib/members/homes'
import type { ServiceClient } from '@/lib/supabase/service'
import { bearsHisName, leadsTo, loadChannels } from './channels'
import { agenciesOf } from './label-channels'
import { fetchAllRows } from '@/lib/supabase/paginate'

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

/**
 * Les chaînes où sortent les clips d'un artiste, et que personne ne lit encore : la sienne, et pour
 * un soliste celles de son groupe tant qu'ils ont la même agence. « Hertz » de Moon Byul est sur
 * la chaîne de Mamamoo ; Wonho, lui, a quitté Starship. Sans elles, sa page montrait ses anciens
 * clips et n'aurait pas eu les suivants.
 *
 * Un groupe ne reçoit que la sienne, s'il n'en a aucune à son nom : DRIPPIN n'avait que celle de son
 * label.
 */
export function missingOwnChannels(
  artists: readonly Artist[],
  homes: ReadonlyMap<string, readonly { id: string }[]>,
  sources: readonly Source[],
): Channel[] {
  const byId = new Map(artists.map((artist) => [artist.id, artist]))
  const sourcesOf = Map.groupBy(sources, ({ group_id }) => group_id)
  const lower = (artist: Artist) => agenciesOf(artist).map((agency) => agency.toLowerCase())

  return artists.flatMap((artist): Channel[] => {
    const known = sourcesOf.get(artist.id) ?? []
    const link = (artist.links as { youtube?: string } | null)?.youtube
    const own = link ? [{ url: link, channel_id: null, from: 'YouTube' }] : []
    const hasOwn = known.some(({ url }) => bearsHisName(url, artist.name))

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
    const all = artist.is_solo ? [...own, ...ofHisGroups] : hasOwn ? [] : own
    const isKnown = ({ url, channel_id }: Pick<Source, 'url' | 'channel_id'>) =>
      leadsTo(url, known) ||
      (channel_id !== null && known.some((source) => source.channel_id === channel_id))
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

/** Relie chaque artiste à ses chaînes. Renvoie ce qui a été ajouté. */
export async function linkOwnChannels(supabase: ServiceClient): Promise<string[]> {
  const [homes, artists, sources] = await Promise.all([
    loadHomeGroups(supabase),
    fetchAllRows((from, to) =>
      supabase
        .from('groups')
        .select('id, name, agency, is_solo, links')
        .is('part_of', null)
        .order('id')
        .range(from, to),
    ),
    loadChannels(supabase),
  ])
  const missing = missingOwnChannels(artists, homes, sources)
  if (missing.length === 0) return []
  const { error: failed } = await supabase.from('sources').insert(missing)
  if (failed) throw new Error(`chaînes des artistes : ${failed.message}`)
  return missing.map(({ name }) => name)
}
