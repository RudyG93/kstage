import { extractYouTubeId } from '@/lib/events/youtube-id'
import { avatarForGroup } from '@/lib/images/refresh'
import { matchesGroup } from '@/lib/scrapers/group-match'
import {
  parseSpotifyArtistId,
  spotifyArtistById,
  spotifyNameMatches,
  spotifyToken,
} from '@/lib/spotify'
import type { ServiceClient } from '@/lib/supabase/service'

/**
 * La première image d'un artiste tout juste ajouté. Sans image il n'est pas
 * publié (migration 0079) : l'ajouter puis attendre le robot du lendemain le
 * rendait introuvable, alors que l'administration annonçait « sur KStage ».
 *
 * Quatre sources sûres, dans l'ordre : sa photo dans son groupe s'il se lance en
 * solo, sa fiche Spotify, l'avatar de SA chaîne YouTube (jamais celle d'un
 * label), puis la vignette de son dernier clip. Aucune recherche par nom : un
 * homonyme célèbre gagnerait. Pas d'image de Fandom non plus : il refuse de les
 * donner aux robots, et on respecte.
 */
export async function findFirstImage(
  supabase: ServiceClient,
  groupId: string,
  youtubeKey?: string,
): Promise<boolean> {
  const { data: group } = await supabase
    .from('groups')
    .select('id, name, name_aliases, image_url, is_solo, links')
    .eq('id', groupId)
    .single()
  if (!group) return false
  if (group.image_url) return true

  const image =
    (group.is_solo ? await photoFromTheirGroup(supabase, groupId) : null) ??
    (await spotifyImage(group)) ??
    (youtubeKey ? await channelAvatar(supabase, group, youtubeKey) : null) ??
    (await clipImage(supabase, group))
  if (!image) return false

  const { error } = await supabase.from('groups').update({ image_url: image }).eq('id', groupId)
  if (error) throw new Error(`image : ${error.message}`)
  return true
}

/** Un membre qui se lance en solo apporte sa photo, son vrai nom et sa date de naissance. */
async function photoFromTheirGroup(supabase: ServiceClient, groupId: string) {
  const { data: soloist } = await supabase
    .from('members')
    .select('id, photo_url, photo_source_key, photo_credit, real_name, birthday')
    .eq('group_id', groupId)
    .eq('position', 'Soloist')
    .maybeSingle()
  if (!soloist) return null
  const { data: memberships } = await supabase
    .from('members')
    .select('photo_url, photo_source_key, photo_credit, real_name, birthday')
    .eq('canonical_id', soloist.id)
  const known = (memberships ?? []).find((m) => m.photo_url)
  if (!known) return soloist.photo_url

  const own = soloist.photo_url
  const kept = own ? soloist : known
  await supabase
    .from('members')
    .update({
      photo_url: kept.photo_url,
      photo_source_key: kept.photo_source_key,
      photo_credit: kept.photo_credit,
      real_name: soloist.real_name ?? known.real_name,
      birthday: soloist.birthday ?? known.birthday,
    })
    .eq('id', soloist.id)
  return kept.photo_url
}

export interface FirstImagesSummary {
  tried: number
  found: string[]
  errors: string[]
}

/** Chaque jour, pour ceux qui n'en ont toujours pas : une fiche ou une chaîne a pu naître. */
export async function findFirstImages(
  supabase: ServiceClient,
  youtubeKey?: string,
): Promise<FirstImagesSummary> {
  const { data } = await supabase
    .from('groups')
    .select('id, name')
    .is('image_url', null)
    .order('created_at', { ascending: false })
    .limit(20)
  const summary: FirstImagesSummary = { tried: data?.length ?? 0, found: [], errors: [] }
  for (const { id, name } of data ?? []) {
    try {
      if (await findFirstImage(supabase, id, youtubeKey)) summary.found.push(name)
    } catch (e) {
      summary.errors.push(`${name} : ${String(e)}`)
    }
  }
  return summary
}

/**
 * La vignette de son dernier clip : l'image choisie par l'agence. Une sous-unité
 * sort les siens sur la page de son groupe (« tripleS Aura ‘Dream Drip’ »).
 */
async function clipImage(supabase: ServiceClient, group: NamedGroup): Promise<string | null> {
  const { data: people } = await supabase
    .from('members')
    .select('canonical_id')
    .eq('group_id', group.id)
  const elsewhere = (people ?? []).flatMap(({ canonical_id }) => canonical_id ?? [])
  const { data: homes } = await supabase.from('members').select('group_id').in('id', elsewhere)
  const { data: clips } = await supabase
    .from('events')
    .select('title, source_url, group_id')
    .eq('type', 'mv')
    .eq('mv_kind', 'main')
    .eq('hidden', false)
    .in('group_id', [group.id, ...new Set((homes ?? []).map(({ group_id }) => group_id))])
    .order('start_at', { ascending: false })
  const clip = (clips ?? []).find(
    ({ group_id, title }) =>
      group_id === group.id || matchesGroup(title, group.name, group.name_aliases ?? []),
  )
  const video = extractYouTubeId(clip?.source_url)
  if (!video) return null
  // La grande n'existe pas pour tous les clips.
  for (const size of ['maxresdefault', 'hqdefault']) {
    const url = `https://i.ytimg.com/vi/${video}/${size}.jpg`
    if ((await fetch(url, { method: 'HEAD' })).ok) return url
  }
  return null
}

interface NamedGroup {
  id: string
  name: string
  name_aliases: string[] | null
  image_url: string | null
  links: unknown
}

async function spotifyImage(group: NamedGroup): Promise<string | null> {
  const id = parseSpotifyArtistId((group.links as Record<string, string> | null)?.spotify)
  const token = id && (await spotifyToken())
  if (!id || !token) return null
  const found = await spotifyArtistById(id, token)
  if (!found.ok || !spotifyNameMatches(group.name, found.artist.name, group.name_aliases ?? []))
    return null
  return found.artist.image ?? null
}

async function channelAvatar(
  supabase: ServiceClient,
  group: NamedGroup,
  key: string,
): Promise<string | null> {
  const { data: sources } = await supabase
    .from('sources')
    .select('channel_id')
    .eq('group_id', group.id)
    .eq('type', 'youtube_api')
    .not('channel_id', 'is', null)
  const ids = (sources ?? []).map((source) => source.channel_id)
  if (ids.length === 0) return null
  const res = await fetch(
    `https://www.googleapis.com/youtube/v3/channels?part=snippet&id=${ids.join(',')}&key=${key}`,
  )
  if (!res.ok) return null
  const { items = [] } = (await res.json()) as {
    items?: { snippet?: Parameters<typeof avatarForGroup>[1] }[]
  }
  for (const { snippet } of items) {
    const avatar = avatarForGroup(group, snippet)
    if (avatar) return avatar
  }
  return null
}
