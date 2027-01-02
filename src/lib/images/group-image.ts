import { extractYouTubeId } from '@/lib/events/youtube-id'
import { countFaces } from '@/lib/images/cloudinary'
import { avatarForGroup } from '@/lib/images/refresh'
import { isOwnClip } from '@/lib/members/own-clips'
import { matchesGroup } from '@/lib/scrapers/group-match'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'

// L'image d'un artiste, relue chaque jour : elle change avec ses clips, sans que personne n'y
// touche. Un groupe prend la vignette de son dernier clip où l'on voit du monde ; un soliste,
// son portrait ; à défaut, l'avatar de SA chaîne YouTube, jamais celui d'un label.
//
// Aucune recherche par nom : un homonyme célèbre gagnerait. Rien de Spotify : leurs conditions
// interdisent de garder une image. Rien de Fandom non plus, qui refuse de les donner.

/**
 * Les images qu'on suit. Celles de `group-photos` ont été choisies dans l'administration, ou
 * importées avec l'artiste : elles restent.
 */
const FOLLOWED =
  /^https:\/\/(?:i\.ytimg\.com|yt3\.(?:ggpht|googleusercontent)\.com)\/|\/member-photos\//
export const isFollowed = (url: string | null) => url === null || FOLLOWED.test(url)

/** Des peluches, une statue, un dessin, des dos : Cloudinary y a vu des visages. */
const NOT_THEM = new Set([
  'xcFbyuzd9S8', // aespa
  'R856GYdEcPg', // DAY6
  '2EFwncas9Z4', // MONSTA X
  'QF6P6BSPDRw', // SHINee
  'iZzpq5iqevg', // FIFTY FIFTY
  'hq9G06IAx_w', // TIOT
  'mt6gODAEpxY', // P1Harmony
  '1EGDSdhCCi8', // xikers
])

/** On ne remonte pas plus loin : mieux vaut un visage d'aujourd'hui qu'un groupe d'il y a trois ans. */
const RECENT = 5
const LAST = 7
const AT_ONCE = 6

const thumbnail = (video: string) => `https://i.ytimg.com/vi/${video}/hq720.jpg`
/** La seule taille qui existe pour toutes les vidéos. */
const smallThumbnail = (video: string) => `https://i.ytimg.com/vi/${video}/hqdefault.jpg`

/** La vignette récente qui montre le groupe ; sinon un visage ; sinon la dernière. */
export async function pickThumbnail(
  videos: readonly string[],
  people: 1 | 2,
  faces: typeof countFaces = countFaces,
): Promise<string | null> {
  let someone: string | null = null
  let latest: string | null = null
  for (const [i, video] of videos
    .filter((id) => !NOT_THEM.has(id))
    .slice(0, LAST)
    .entries()) {
    if (someone && i >= RECENT) break
    const url = thumbnail(video)
    const seen = await faces(url)
    if (seen === null) continue
    if (seen >= people && i < RECENT) return url
    if (seen > 0) someone ??= url
    latest ??= url
  }
  return someone ?? latest
}

interface Artist {
  id: string
  name: string
  name_aliases: string[] | null
  image_url: string | null
  is_solo: boolean
  part_of: string | null
}

interface Clip {
  group_id: string
  title: string
  singers: string | null
  mv_kind: string | null
  source_url: string | null
}

/** Ses clips officiels, les derniers d'abord ; ses performances ensuite. */
async function loadClips(supabase: ServiceClient): Promise<Clip[]> {
  const clips = await fetchAllRows((from, to) =>
    supabase
      .from('events')
      .select('id, group_id, title, singers, mv_kind, source_url')
      .eq('type', 'mv')
      .in('mv_kind', ['main', 'performance'])
      .eq('hidden', false)
      // Le clip d'un membre seul n'est pas l'image du groupe.
      .is('member_id', null)
      .is('video_gone_at', null)
      .lte('start_at', new Date().toISOString())
      .order('start_at', { ascending: false })
      .order('id')
      .range(from, to),
  )
  return [
    ...clips.filter(({ mv_kind }) => mv_kind === 'main'),
    ...clips.filter(({ mv_kind }) => mv_kind !== 'main'),
  ]
}

interface Member {
  id: string
  group_id: string
  stage_name: string
  canonical_id: string | null
  groups: { is_solo: boolean }
}

const loadMembers = (supabase: ServiceClient): Promise<Member[]> =>
  fetchAllRows((from, to) =>
    supabase
      .from('members')
      .select('id, group_id, stage_name, canonical_id, groups!inner(is_solo)')
      .order('id')
      .range(from, to),
  )

/**
 * Une sous-unité sort ses clips sur la page de son groupe : « tripleS Aura ‘Dream Drip’ ». La page
 * d'un soliste, elle, ne montre que lui : Mimi seule a illustré OH MY GIRL.
 */
function homesOf(members: readonly Member[]): Map<string, Set<string>> {
  const groupOf = new Map(
    members.filter(({ groups }) => !groups.is_solo).map(({ id, group_id }) => [id, group_id]),
  )
  const homes = new Map<string, Set<string>>()
  for (const { group_id, canonical_id } of members) {
    const home = canonical_id && groupOf.get(canonical_id)
    if (home && home !== group_id) homes.set(group_id, (homes.get(group_id) ?? new Set()).add(home))
  }
  return homes
}

function videosOf(
  artist: Artist,
  clips: readonly Clip[],
  homes: ReadonlySet<string>,
  members: readonly string[],
): string[] {
  const theirs = clips.filter(
    ({ group_id, title, singers }) =>
      group_id === artist.id ||
      (group_id === artist.part_of && singers === artist.name) ||
      (!artist.part_of &&
        homes.has(group_id) &&
        matchesGroup(title, artist.name, artist.name_aliases ?? [])),
  )
  // « MARGO [N-ID] ‘MY BLOOD’ » est un clip de N-ID, pas une image de N-ID. À moins de n'avoir
  // que ça : « DK X SEUNGKWAN » porte le nom de ses deux membres.
  const together = theirs.filter(({ title }) => !members.some((name) => isOwnClip(title, name)))
  return (together.length > 0 ? together : theirs).flatMap(
    ({ source_url }) => extractYouTubeId(source_url) || [],
  )
}

export interface GroupImagesSummary {
  checked: number
  updated: string[]
  /** Toujours sans image, donc pas publiés (migration 0079). */
  without: string[]
  errors: string[]
}

/** Tous les artistes suivis, ou un seul, à peine ajouté. */
export async function refreshGroupImages(
  supabase: ServiceClient,
  { youtubeKey, groupId }: { youtubeKey?: string; groupId?: string } = {},
): Promise<GroupImagesSummary> {
  const [groups, clips, members] = await Promise.all([
    fetchAllRows((from, to) => {
      const query = supabase
        .from('groups')
        .select('id, name, name_aliases, image_url, is_solo, part_of')
        .order('id')
        .range(from, to)
      return groupId ? query.eq('id', groupId) : query
    }),
    loadClips(supabase),
    loadMembers(supabase),
  ])
  const homes = homesOf(members)
  const membersOf = Map.groupBy(members, ({ group_id }) => group_id)
  const imageOf = new Map(groups.map(({ id, image_url }) => [id, image_url]))
  const isBorrowed = ({ image_url, part_of }: Artist) =>
    part_of !== null && image_url === imageOf.get(part_of)
  const followed = groups.filter((group) => isFollowed(group.image_url) || isBorrowed(group))
  const summary: GroupImagesSummary = {
    checked: followed.length,
    updated: [],
    without: [],
    errors: [],
  }

  const refresh = async (artist: Artist) => {
    const names = (membersOf.get(artist.id) ?? []).map(({ stage_name }) => stage_name)
    const videos = videosOf(
      artist,
      clips,
      homes.get(artist.id) ?? new Set(),
      artist.is_solo ? [] : names,
    )
    const image =
      (artist.is_solo ? await portraitOf(supabase, artist.id) : null) ??
      (await pickThumbnail(videos, artist.is_solo ? 1 : 2)) ??
      // Rien de mieux : ce qu'il a déjà reste.
      artist.image_url ??
      // Une sous-unité dont on n'a pas le clip : l'image de son groupe, et sa page est publiée.
      imageOf.get(artist.part_of ?? '') ??
      (youtubeKey ? await channelAvatar(supabase, artist, youtubeKey) : null) ??
      (videos[0] ? smallThumbnail(videos[0]) : null)
    if (!image) summary.without.push(artist.name)
    if (!image || image === artist.image_url) return
    const { error } = await supabase.from('groups').update({ image_url: image }).eq('id', artist.id)
    if (error) throw new Error(error.message)
    summary.updated.push(artist.name)
  }
  for (let i = 0; i < followed.length; i += AT_ONCE) {
    await Promise.all(
      followed.slice(i, i + AT_ONCE).map((artist) =>
        refresh(artist).catch((e: unknown) => {
          summary.errors.push(`${artist.name} : ${e instanceof Error ? e.message : String(e)}`)
        }),
      ),
    )
  }
  return summary
}

/**
 * Le portrait d'un soliste. Un membre qui se lance en solo apporte sa photo, son vrai nom et sa
 * date de naissance.
 */
async function portraitOf(supabase: ServiceClient, groupId: string): Promise<string | null> {
  const { data: soloist } = await supabase
    .from('members')
    .select('id, photo_url, real_name, birthday')
    .eq('group_id', groupId)
    .eq('position', 'Soloist')
    .maybeSingle()
  if (!soloist || soloist.photo_url) return soloist?.photo_url ?? null
  const { data: memberships } = await supabase
    .from('members')
    .select('photo_url, photo_source_key, photo_credit, real_name, birthday')
    .eq('canonical_id', soloist.id)
  const known = (memberships ?? []).find(({ photo_url }) => photo_url)
  if (!known) return null

  const { error } = await supabase
    .from('members')
    .update({
      photo_url: known.photo_url,
      photo_source_key: known.photo_source_key,
      photo_credit: known.photo_credit,
      real_name: soloist.real_name ?? known.real_name,
      birthday: soloist.birthday ?? known.birthday,
    })
    .eq('id', soloist.id)
  if (error) throw new Error(error.message)
  return known.photo_url
}

async function channelAvatar(
  supabase: ServiceClient,
  artist: Artist,
  key: string,
): Promise<string | null> {
  const { data: sources } = await supabase
    .from('sources')
    .select('channel_id')
    .eq('group_id', artist.id)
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
    const avatar = avatarForGroup(artist, snippet)
    if (avatar) return avatar
  }
  return null
}
