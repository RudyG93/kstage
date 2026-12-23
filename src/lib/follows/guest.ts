import { cookies } from 'next/headers'
import { trackFollowMilestones } from '@/lib/analytics/milestones'
import type { createClient } from '@/lib/supabase/server'

/**
 * Groupes suivis SANS compte, gardés dans un cookie.
 *
 * Un cookie plutôt que `localStorage` : il part avec chaque requête, donc le
 * serveur construit directement le calendrier du visiteur. À l'inscription ou à
 * la connexion, `claimGuestFollows` verse ces groupes dans le compte.
 *
 * Un visiteur peut écrire ce qu'il veut dans ses cookies : tout ce qui sort
 * d'ici est repassé par `parseGuestFollows`.
 */
const GUEST_COOKIE = 'kstage_follows'

/** 60 identifiants ≈ 2,2 Ko ; un cookie est limité à 4 Ko. */
export const GUEST_FOLLOWS_MAX = 60

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
// Le point n'est pas ré-encodé dans un cookie (une virgule deviendrait `%2C`).
const SEPARATOR = '.'

export function parseGuestFollows(value: string | undefined): string[] {
  const ids = (value ?? '').split(SEPARATOR).filter((id) => UUID_RE.test(id))
  return [...new Set(ids)].slice(0, GUEST_FOLLOWS_MAX)
}

export async function readGuestFollows(): Promise<string[]> {
  return parseGuestFollows((await cookies()).get(GUEST_COOKIE)?.value)
}

/** Remplace la liste ; renvoie ce qui a réellement été gardé. */
export async function writeGuestFollows(groupIds: string[]): Promise<string[]> {
  const kept = parseGuestFollows(groupIds.join(SEPARATOR))
  const store = await cookies()
  if (kept.length === 0) {
    store.delete(GUEST_COOKIE)
  } else {
    store.set(GUEST_COOKIE, kept.join(SEPARATOR), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 365 * 24 * 60 * 60,
      path: '/',
    })
  }
  return kept
}

/**
 * Verse les groupes du visiteur dans son compte, puis efface le cookie. À
 * appeler juste après l'ouverture d'une session. Un échec est journalisé sans
 * bloquer la connexion, et le cookie reste : on réessaiera la prochaine fois.
 */
export async function claimGuestFollows(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<void> {
  const guestIds = await readGuestFollows()
  if (guestIds.length === 0) return

  // Un groupe supprimé entre-temps ferait échouer TOUT l'enregistrement.
  const { data: groups, error: groupsError } = await supabase
    .from('groups')
    .select('id')
    .in('id', guestIds)
  const rows = (groups ?? []).map(({ id }) => ({ user_id: userId, group_id: id }))
  const { error } = groupsError
    ? { error: groupsError }
    : await supabase
        .from('user_follows')
        .upsert(rows, { onConflict: 'user_id,group_id', ignoreDuplicates: true })
  if (error) {
    console.error('[guest-follows] claim failed', error.message)
    return
  }
  await writeGuestFollows([])
  await trackFollowMilestones(userId)
}
