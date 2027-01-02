'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { isAdmin } from '@/lib/auth/admin'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { normalizeUsername } from './validation'
import { isValidTimeZone } from './timezone'
import type { PlainMessage } from '@/lib/i18n/translate'

export type ProfileState = { error: PlainMessage } | { ok: true } | null
export type AvatarResult = { error: PlainMessage } | { ok: true; avatarUrl: string }

const AVATAR_MAX_BYTES = 2 * 1024 * 1024
const AVATAR_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
}

/** Chemin storage d'une URL d'avatar du bucket `avatars` si elle appartient au
 *  dossier de l'utilisateur, sinon null (URL externe/legacy). Sert au nettoyage
 *  de l'ancien fichier après un upload sur chemin unique. */
function ownAvatarPath(url: string | null, userId: string): string | null {
  if (!url) return null
  const i = url.indexOf('/avatars/')
  if (i === -1) return null
  const path = url.slice(i + '/avatars/'.length).split('?')[0]
  return path.startsWith(`${userId}/`) ? path : null
}

/** Définit (ou retire si null) le bias = membre favori du user. */
export async function setBias(
  memberId: string | null,
): Promise<{ error: PlainMessage } | { ok: true }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { error } = await supabase
    .from('profiles')
    .update({ bias_member_id: memberId })
    .eq('id', user.id)
  if (error) return { error: 'Could not save your bias.' }
  revalidatePath('/', 'layout')
  return { ok: true }
}

/** Définit (ou retire si null) le groupe/artiste favori du user. */
export async function setFavoriteGroup(
  groupId: string | null,
): Promise<{ error: PlainMessage } | { ok: true }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { error } = await supabase
    .from('profiles')
    .update({ favorite_group_id: groupId })
    .eq('id', user.id)
  if (error) return { error: 'Could not save your favorite.' }
  revalidatePath('/', 'layout')
  return { ok: true }
}

/** L'heure du dernier appareil. Confort : un échec ne se montre pas, la prochaine visite réessaie. */
export async function rememberDeviceTimeZone(timeZone: string): Promise<void> {
  if (!isValidTimeZone(timeZone)) return
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims.sub) return
  const { error } = await supabase
    .from('account_settings')
    .upsert({ user_id: data.claims.sub, device_time_zone: timeZone })
  if (error) console.error('[time-zone] account_settings', error.message)
}

/** Le pseudo (sa casse est conservée ; unicité citext) et le fuseau. */
export async function updateProfile(
  _prev: ProfileState,
  formData: FormData,
): Promise<ProfileState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const parsed = normalizeUsername(String(formData.get('username') ?? ''))
  if ('error' in parsed) return { error: parsed.error }

  const { error } = await supabase.from('profiles').upsert({ id: user.id, username: parsed.value })
  if (error) {
    if (/duplicate key|unique/i.test(error.message)) {
      return { error: 'That username is already taken.' }
    }
    return { error: 'Could not save your profile. Please try again.' }
  }

  // « Automatique » envoie un texte vide : on suit alors l'appareil.
  const timeZone = formData.get('timezone')
  const { error: settingsError } = await supabase
    .from('account_settings')
    .upsert({ user_id: user.id, time_zone: isValidTimeZone(timeZone) ? timeZone : null })
  if (settingsError) return { error: 'Could not save your profile. Please try again.' }

  revalidatePath('/account')
  revalidatePath('/', 'layout')
  return { ok: true }
}

/** Upload + persiste l'avatar immédiatement (découplé du username). */
export async function updateAvatar(formData: FormData): Promise<AvatarResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const file = formData.get('avatar')
  if (!(file instanceof File) || file.size === 0) return { error: 'No image provided.' }
  if (file.size > AVATAR_MAX_BYTES) return { error: 'Avatar must be 2 MB or smaller.' }
  const ext = AVATAR_EXT[file.type]
  if (!ext) return { error: 'Avatar must be a PNG, JPEG or WebP image.' }

  // Chemin UNIQUE par upload → INSERT simple (pas d'upsert). L'upsert exigeait
  // un SELECT sur le bucket pour retrouver l'objet existant ; or 0035 a retiré
  // cette policy SELECT → l'upsert tombait en collision unique (bug « changement
  // d'avatar »). Un chemin neuf ne dépend que de la policy INSERT « own folder ».
  // L'URL change à chaque fois → plus besoin du cache-bust `?v=`.
  const path = `${user.id}/${crypto.randomUUID()}.${ext}`
  const { error: uploadErr } = await supabase.storage
    .from('avatars')
    .upload(path, file, { contentType: file.type })
  if (uploadErr) return { error: 'Could not upload the avatar. Please try again.' }

  const { data: pub } = supabase.storage.from('avatars').getPublicUrl(path)
  const avatarUrl = pub.publicUrl

  // Ancien avatar (chemin unique → sinon accumulation d'orphelins).
  const { data: prev } = await supabase
    .from('profiles')
    .select('avatar_url')
    .eq('id', user.id)
    .single()

  const { error } = await supabase.from('profiles').upsert({ id: user.id, avatar_url: avatarUrl })
  if (error) return { error: 'Could not save your avatar. Please try again.' }

  // Best-effort : retire l'ancien objet du bucket (ignore toute erreur).
  const oldPath = ownAvatarPath(prev?.avatar_url ?? null, user.id)
  if (oldPath) await supabase.storage.from('avatars').remove([oldPath])

  revalidatePath('/account')
  revalidatePath('/', 'layout')
  return { ok: true, avatarUrl }
}

/** Tout part avec le compte : la base efface ses lignes en cascade. Ses photos sont rangées ailleurs. */
export async function deleteAccount(
  _prev: ProfileState,
  formData: FormData,
): Promise<ProfileState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const failed: ProfileState = { error: 'Could not delete your account. Please try again.' }
  // Ce compte-là ouvre aussi les robots : pas depuis un bouton.
  if (isAdmin(user.email)) return failed

  const { data: profile } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle()
  const typed = String(formData.get('name') ?? '').trim()
  if (typed.toLowerCase() !== (profile?.username ?? user.email)?.toLowerCase())
    return { error: 'That doesn’t match. Check the spelling.' }

  const admin = createServiceClient()
  const avatars = admin.storage.from('avatars')
  const { data: photos } = await avatars.list(user.id)
  if (photos?.length) await avatars.remove(photos.map(({ name }) => `${user.id}/${name}`))
  const { error } = await admin.auth.admin.deleteUser(user.id)
  if (error) return failed

  // Sa session est morte : restent les cookies de ce navigateur.
  await supabase.auth.signOut({ scope: 'local' })
  redirect('/login?deleted=1')
}
