import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { withComebacks } from './comebacks'
import { mergeDiscs, type ShownDisc } from './merge'

const ALBUM = 'album_id, title, kind, released_on, stores'
const LISTED = 'group_id, title, kind, released_on, spotify_id, apple_music_id'

/** La discographie d'un artiste, avec les liens qui marchent dans le pays du visiteur. */
export async function getDiscs(groupId: string): Promise<ShownDisc[]> {
  const supabase = await createClient()
  const [albums, listed, wiki, releases, visitor] = await Promise.all([
    supabase
      .from('apple_albums')
      .select(ALBUM)
      .eq('group_id', groupId)
      .order('album_id')
      .limit(500),
    supabase.from('discs').select(LISTED).eq('group_id', groupId).order('mbid').limit(300),
    supabase
      .from('wiki_discs')
      .select(LISTED)
      .eq('group_id', groupId)
      .order('spotify_id')
      .limit(300),
    supabase
      .from('events')
      .select('slug, title, start_at, groups!inner(name)')
      .eq('group_id', groupId)
      .eq('type', 'release')
      .eq('hidden', false)
      .not('slug', 'is', null)
      .order('start_at')
      .limit(500),
    headers(),
  ])
  for (const { error } of [albums, listed, wiki, releases]) if (error) throw error
  const discs = mergeDiscs(
    albums.data ?? [],
    listed.data ?? [],
    visitor.get('x-vercel-ip-country'),
    wiki.data ?? [],
  )
  const [release] = releases.data ?? []
  return release ? withComebacks(discs, releases.data ?? [], release.groups.name) : discs
}

/** Les disques sortis entre deux jours, bornes comprises : tous les artistes, ou un seul. */
export async function getDiscsBetween(from: string, to: string, groupId?: string) {
  const supabase = await createClient()
  const of = groupId ? { group_id: groupId } : {}
  const [albums, listed, wiki] = await Promise.all([
    supabase
      .from('apple_albums')
      .select(`group_id, ${ALBUM}`)
      .match(of)
      .gte('released_on', from)
      .lte('released_on', to)
      .order('album_id')
      .limit(1000),
    supabase
      .from('discs')
      .select(LISTED)
      .match(of)
      .gte('released_on', from)
      .lte('released_on', to)
      .order('mbid')
      .limit(1000),
    supabase
      .from('wiki_discs')
      .select(LISTED)
      .match(of)
      .gte('released_on', from)
      .lte('released_on', to)
      .order('spotify_id')
      .limit(1000),
  ])
  if (albums.error) throw albums.error
  if (listed.error) throw listed.error
  if (wiki.error) throw wiki.error
  return { albums: albums.data, listed: [...listed.data, ...wiki.data] }
}

export type MonthDiscs = Awaited<ReturnType<typeof getDiscsBetween>>
