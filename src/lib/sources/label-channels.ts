import type { ServiceClient } from '@/lib/supabase/service'

/** À partir de là, une chaîne partagée est celle de l'agence, pas d'un artiste. */
const MIN_GROUPS = 3

interface Artist {
  id: string
  name: string
  agency: string | null
  is_solo: boolean
}
interface Source {
  group_id: string | null
  channel_id: string | null
  url: string
}
interface MissingChannel {
  artist: Artist
  agency: string
  channelId: string
  url: string
}

/** « JYP Entertainment · SQU4D » → les deux noms. */
export const agenciesOf = ({ agency }: Pick<Artist, 'agency'>) =>
  (agency ?? '').split(' · ').flatMap((a) => a.trim() || [])

/**
 * Un artiste ajouté par le robot n'a que sa propre chaîne, alors que ses clips
 * sortent chez son agence : oftheblue a débuté sans son premier clip, publié par JYP
 * Entertainment. La chaîne d'une agence se reconnaît à ses groupes : au moins trois.
 * Les solistes ne comptent pas, ils feraient de la chaîne d'i-dle celle de Cube.
 */
export function missingLabelChannels(
  artists: readonly Artist[],
  sources: readonly Source[],
): MissingChannel[] {
  const byId = new Map(artists.map((artist) => [artist.id, artist]))
  const channels = Map.groupBy(
    sources.filter((s) => s.channel_id && s.group_id),
    (s) => s.channel_id!,
  )
  const missing: MissingChannel[] = []
  for (const [channelId, users] of channels) {
    const owners = new Set(users.map((s) => s.group_id))
    const groups = [...owners].flatMap((id) => byId.get(id!) ?? []).filter((g) => !g.is_solo)
    const counts = Map.groupBy(groups.flatMap(agenciesOf), (agency) => agency.toLowerCase())
    for (const [key, [agency, ...others]] of counts) {
      if (others.length + 1 < MIN_GROUPS) continue
      for (const artist of artists) {
        if (owners.has(artist.id) || !artist.agency?.toLowerCase().includes(key)) continue
        owners.add(artist.id)
        missing.push({ artist, agency, channelId, url: users[0].url })
      }
    }
  }
  return missing
}

/** Relie chaque artiste à la chaîne de son agence. Renvoie ce qui a été ajouté. */
export async function linkLabelChannels(supabase: ServiceClient): Promise<string[]> {
  const [artists, sources] = await Promise.all([
    supabase
      .from('groups')
      .select('id, name, agency, is_solo')
      .is('disbanded_on', null)
      .is('part_of', null),
    supabase.from('sources').select('group_id, channel_id, url').eq('type', 'youtube_api'),
  ])
  const error = artists.error ?? sources.error
  if (error) throw new Error(`chaînes d'agence : ${error.message}`)

  const missing = missingLabelChannels(artists.data ?? [], sources.data ?? [])
  if (missing.length === 0) return []
  const { error: failed } = await supabase.from('sources').insert(
    missing.map(({ artist, agency, channelId, url }) => ({
      type: 'youtube_api',
      name: `${artist.name} — ${agency}`,
      url,
      channel_id: channelId,
      group_id: artist.id,
    })),
  )
  if (failed) throw new Error(`chaînes d'agence : ${failed.message}`)
  return missing.map(({ artist, agency }) => `${artist.name} : ${agency}`)
}
