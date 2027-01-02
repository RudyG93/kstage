import { creditOf } from '@/lib/events/listen'
import { createClient } from '@/lib/supabase/server'
import { visitorCountry } from '@/lib/visitor-country'
import { withComebacks } from './comebacks'
import { mergeDiscs, type ShownDisc } from './merge'

const ALBUM = 'album_id, title, kind, released_on, stores'
const LISTED = 'group_id, title, kind, released_on, spotify_id, apple_music_id'

/**
 * La discographie d'un artiste, avec les liens qui marchent dans le pays du visiteur. Les pages des
 * sorties d'une sous-unité (`unit`) sont celles de son groupe qui portent son nom.
 */
export async function getDiscs(
  groupId: string,
  unit?: { name: string; part_of: string | null },
): Promise<ShownDisc[]> {
  const supabase = await createClient()
  const [albums, listed, wiki, releases, country] = await Promise.all([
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
      .eq('group_id', unit?.part_of ?? groupId)
      .eq('type', 'release')
      .eq('hidden', false)
      .not('slug', 'is', null)
      .order('start_at')
      .limit(500),
    visitorCountry(),
  ])
  for (const { error } of [albums, listed, wiki, releases]) if (error) throw error
  const discs = mergeDiscs(albums.data ?? [], listed.data ?? [], country, wiki.data ?? [])
  const own = (releases.data ?? []).filter(
    ({ title, groups }) =>
      !unit?.part_of || creditOf({ title, groupName: groups.name }).artist === unit.name,
  )
  const [release] = own
  return release ? withComebacks(discs, own, release.groups.name) : discs
}

/** « Waking Up The City » compte pour EXO, chez qui la sortie d'EXO-KASE est rangée. */
const atHome = <T extends { group_id: string; groups: { part_of: string | null } }>({
  groups,
  ...disc
}: T) => ({ ...disc, group_id: groups.part_of ?? disc.group_id })

/** Les disques sortis entre deux jours, bornes comprises : tous les artistes, ou un seul. */
export async function getDiscsBetween(from: string, to: string, groupId?: string) {
  const supabase = await createClient()
  const of = groupId ? `id.eq.${groupId},part_of.eq.${groupId}` : 'id.not.is.null'
  const [albums, listed, wiki] = await Promise.all([
    supabase
      .from('apple_albums')
      .select(`group_id, ${ALBUM}, groups!inner(part_of)`)
      .or(of, { referencedTable: 'groups' })
      .gte('released_on', from)
      .lte('released_on', to)
      .order('album_id')
      .limit(1000),
    supabase
      .from('discs')
      .select(`${LISTED}, groups!inner(part_of)`)
      .or(of, { referencedTable: 'groups' })
      .gte('released_on', from)
      .lte('released_on', to)
      .order('mbid')
      .limit(1000),
    supabase
      .from('wiki_discs')
      .select(`${LISTED}, groups!inner(part_of)`)
      .or(of, { referencedTable: 'groups' })
      .gte('released_on', from)
      .lte('released_on', to)
      .order('spotify_id')
      .limit(1000),
  ])
  if (albums.error) throw albums.error
  if (listed.error) throw listed.error
  if (wiki.error) throw wiki.error
  return { albums: albums.data.map(atHome), listed: [...listed.data, ...wiki.data].map(atHome) }
}

export type MonthDiscs = Awaited<ReturnType<typeof getDiscsBetween>>
