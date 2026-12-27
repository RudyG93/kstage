'use server'

import { redirect } from 'next/navigation'
import { revalidatePath, revalidateTag } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { isAdmin } from '@/lib/auth/admin'
import { requireAdmin } from '@/lib/auth/require-admin'
import { hostUpload, selfHostImage } from '@/lib/images/self-host'
import { createServiceClient } from '@/lib/supabase/service'

/** Dans `group-photos`, aucun robot n'y touche (`isFollowed`). */
const HAND_PICKED = 'admin-'

export type BannerResult = { error: string } | { ok: true; bannerUrl: string }

/** Enregistre un bandeau recadré manuellement (admin only). */
export async function setGroupBanner(groupId: string, formData: FormData): Promise<BannerResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  if (!isAdmin(user.email)) return { error: 'Réservé à l’administration.' }

  const file = formData.get('banner')
  if (!(file instanceof File) || file.size === 0) return { error: 'Il manque l’image.' }

  const admin = createServiceClient()
  const path = `${groupId}.jpg`
  const { error: upErr } = await admin.storage
    .from('banners')
    .upload(path, file, { upsert: true, contentType: 'image/jpeg' })
  if (upErr) return { error: 'Le bandeau n’a pas pu être envoyé.' }

  const { data: pub } = admin.storage.from('banners').getPublicUrl(path)
  const bannerUrl = `${pub.publicUrl}?v=${Date.now()}`

  const { error } = await admin.from('groups').update({ banner_url: bannerUrl }).eq('id', groupId)
  if (error) return { error: 'Le bandeau n’a pas pu être enregistré.' }

  revalidatePath('/', 'layout')
  revalidatePath('/admin/content')
  return { ok: true, bannerUrl }
}

/** Efface l'override manuel pour qu'un groupe retombe sur le crop automatique. */
export async function resetGroupBanner(groupId: string): Promise<{ error: string } | { ok: true }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  if (!isAdmin(user.email)) return { error: 'Réservé à l’administration.' }

  const admin = createServiceClient()
  const { error } = await admin.from('groups').update({ banner_url: null }).eq('id', groupId)
  if (error) return { error: 'Le cadrage n’a pas pu être rétabli.' }

  revalidatePath('/', 'layout')
  revalidatePath('/admin/content')
  return { ok: true }
}

/** Pose l'image d'un groupe depuis une adresse. C'est aussi ce qui le publie (0079). */
export async function setGroupImage(
  groupId: string,
  url: string,
): Promise<{ error: string } | { ok: true; photoUrl: string }> {
  const gate = await requireAdmin()
  if ('error' in gate) return gate

  const hosted = await selfHostImage(url.trim(), 'group-photos', `${HAND_PICKED}${groupId}`)
  if ('error' in hosted) return hosted
  return saveGroupImage(groupId, hosted.url)
}

/** Pose l'image d'un groupe depuis le téléphone de Rudy. */
export async function uploadGroupImage(
  groupId: string,
  form: FormData,
): Promise<{ error: string } | { ok: true; photoUrl: string }> {
  const gate = await requireAdmin()
  if ('error' in gate) return gate

  const path = `${HAND_PICKED}${groupId}`
  const hosted = await hostUpload(form.get('photo'), 'group-photos', path)
  if ('error' in hosted) return hosted
  return saveGroupImage(groupId, hosted.url)
}

async function saveGroupImage(
  groupId: string,
  photoUrl: string,
): Promise<{ error: string } | { ok: true; photoUrl: string }> {
  const { error } = await createServiceClient()
    .from('groups')
    .update({ image_url: photoUrl })
    .eq('id', groupId)
  if (error) return { error: 'L’image n’a pas pu être enregistrée.' }

  for (const tag of ['groups', 'members', 'events']) revalidateTag(tag, { expire: 0 })
  revalidatePath('/', 'layout')
  return { ok: true, photoUrl }
}
