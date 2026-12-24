import { avatarForGroup } from '@/lib/images/refresh'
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
 * Trois sources sûres, dans l'ordre : sa photo dans son groupe s'il se lance en
 * solo, sa fiche Spotify, puis l'avatar de SA chaîne YouTube (jamais celle d'un
 * label). Aucune recherche par nom : un homonyme célèbre gagnerait.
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
    (youtubeKey ? await channelAvatar(supabase, group, youtubeKey) : null)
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
