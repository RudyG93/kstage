import { createClient } from '@/lib/supabase/server'

const COLUMNS = 'group_id, mbid, title, kind, released_on, spotify_id, apple_music_id'

/** Les disques d'un artiste, le plus récent d'abord. */
export async function getDiscs(groupId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('discs')
    .select(COLUMNS)
    .eq('group_id', groupId)
    .order('released_on', { ascending: false })
    .limit(300)
  if (error) throw error
  return data
}

export type Disc = Awaited<ReturnType<typeof getDiscs>>[number]

/** Les disques sortis entre deux jours, bornes comprises. */
export async function getDiscsBetween(from: string, to: string): Promise<Disc[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('discs')
    .select(COLUMNS)
    .gte('released_on', from)
    .lte('released_on', to)
    .limit(1000)
  if (error) throw error
  return data
}
