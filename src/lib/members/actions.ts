'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/auth/require-admin'
import { selfHostImage } from '@/lib/images/self-host'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * Remplace la photo d'un membre par une image distante (self-hostée), admin only.
 * `photo_source_key='admin'` marque l'override manuel — le cron refresh-images le
 * respecte (ne l'écrase pas avec fandom). Sert l'éditeur /admin/content.
 */
export async function setMemberPhoto(
  memberId: string,
  url: string,
): Promise<{ error: string } | { ok: true; photoUrl: string }> {
  const gate = await requireAdmin()
  if ('error' in gate) return gate

  const clean = url.trim()
  if (!clean) return { error: 'Il manque l’adresse de l’image.' }

  const hosted = await selfHostImage(clean, 'member-photos', memberId)
  if ('error' in hosted) return hosted

  const admin = createServiceClient()
  const { error } = await admin
    .from('members')
    .update({
      photo_url: hosted.url,
      photo_source_key: 'admin',
      photo_credit: null,
      photo_checked_at: new Date().toISOString(),
    })
    .eq('id', memberId)
  if (error) return { error: 'La photo n’a pas pu être enregistrée.' }

  revalidatePath('/', 'layout')
  revalidatePath('/admin/content')
  return { ok: true, photoUrl: hosted.url }
}
