'use server'

import { revalidatePath, revalidateTag } from 'next/cache'
import { requireAdmin } from '@/lib/auth/require-admin'
import { picksFor, whatAnswers, type PortraitPick } from '@/lib/admin/portrait-picks'
import { hostUpload, selfHostImage } from '@/lib/images/self-host'
import { originOf } from '@/lib/images/portraits'
import { fetchUploadsPage, resolveChannelsBatch } from '@/lib/scrapers/youtube'
import { createServiceClient } from '@/lib/supabase/service'

type Saved = { error: string } | { ok: true; photoUrl: string }

/** 200 vidéos par chaîne : de quoi remonter à la présentation des membres (5 unités sur 10 000). */
const PAGES = 4

/**
 * Remplace la photo d'un membre par une image distante, copiée chez nous.
 * `photo_source_key='admin'` : le robot Images n'y touche plus.
 */
export async function setMemberPhoto(memberId: string, url: string): Promise<Saved> {
  const gate = await requireAdmin()
  if ('error' in gate) return gate

  const clean = url.trim()
  if (!clean) return { error: 'Il manque l’adresse de l’image.' }

  const hosted = await selfHostImage(clean, 'member-photos', memberId)
  if ('error' in hosted) return hosted
  return save(memberId, hosted.url, null)
}

/**
 * Le portrait que Rudy vient de recadrer : une photo de son téléphone, ou une
 * image d'une vidéo officielle (`video`), dont la page garde alors le lien.
 */
export async function uploadMemberPhoto(memberId: string, form: FormData): Promise<Saved> {
  const gate = await requireAdmin()
  if ('error' in gate) return gate

  const hosted = await hostUpload(form.get('photo'), 'member-photos', `choisie-${memberId}`)
  if ('error' in hosted) return hosted
  const video = form.get('video')
  if (typeof video !== 'string') return save(memberId, hosted.url, null)
  if (!/^[\w-]{11}$/.test(video)) return { error: 'Cette vidéo n’existe pas.' }

  const { data: member } = await createServiceClient()
    .from('members')
    .select('groups!inner(name)')
    .eq('id', memberId)
    .single()
  return save(memberId, hosted.url, { id: video, channel: member?.groups.name ?? 'YouTube' })
}

async function save(
  memberId: string,
  photoUrl: string,
  video: Parameters<typeof originOf>[0],
): Promise<Saved> {
  const { error } = await createServiceClient()
    .from('members')
    .update({
      photo_url: photoUrl,
      ...originOf(video),
      photo_checked_at: new Date().toISOString(),
    })
    .eq('id', memberId)
  if (error) return { error: 'La photo n’a pas pu être enregistrée.' }

  for (const tag of ['groups', 'members', 'events']) revalidateTag(tag, { expire: 0 })
  revalidatePath('/', 'layout')
  return { ok: true, photoUrl }
}

/** Des images à proposer pour chaque membre du groupe, prises sur sa chaîne officielle. */
export async function getPortraitPicks(
  groupId: string,
): Promise<{ error: string } | { picks: Record<string, PortraitPick[]> }> {
  const gate = await requireAdmin()
  if ('error' in gate) return gate
  const key = process.env.YOUTUBE_API_KEY
  if (!key) return { error: 'La clé YouTube manque sur ce serveur.' }

  const supabase = createServiceClient()
  const [{ data: members }, { data: sources }] = await Promise.all([
    supabase.from('members').select('id, stage_name, real_name').eq('group_id', groupId),
    supabase
      .from('sources')
      .select('channel_id')
      .eq('group_id', groupId)
      .eq('type', 'youtube_api')
      .not('channel_id', 'is', null),
  ])
  try {
    const ids = (sources ?? []).flatMap((source) => source.channel_id ?? [])
    const { channels } = await resolveChannelsBatch(ids, key)
    const videos = await whatAnswers(
      [...channels.values()].map(({ uploadsPlaylistId }) => readUploads(uploadsPlaylistId, key)),
    )
    return { picks: picksFor(members ?? [], videos) }
  } catch (e) {
    console.error(`portrait picks ${groupId}: ${String(e)}`)
    return { error: 'YouTube ne répond pas. Tu peux envoyer une photo.' }
  }
}

async function readUploads(playlistId: string, key: string) {
  const videos: { videoId: string; title: string }[] = []
  let page: string | undefined
  for (let read = 0; read < PAGES; read++) {
    const { items, nextPageToken } = await fetchUploadsPage(playlistId, key, page)
    videos.push(...items)
    if (!nextPageToken) break
    page = nextPageToken
  }
  return videos
}
