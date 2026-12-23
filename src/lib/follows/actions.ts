'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { trackFollowMilestones } from '@/lib/analytics/milestones'
import { GUEST_FOLLOWS_MAX, readGuestFollows, writeGuestFollows } from './guest'
import type { PlainMessage } from '@/lib/i18n/translate'

/** `guestTotal` : nombre de groupes gardés dans ce navigateur, faute de compte. */
export type FollowResult = { error: PlainMessage } | { guestTotal: number | null }

const GUEST_LIMIT_ERROR: PlainMessage = `You can follow ${GUEST_FOLLOWS_MAX} groups without an account. Sign up to add more.`

export async function toggleFollow(groupId: string, isFollowing: boolean): Promise<FollowResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    const current = await readGuestFollows()
    if (!isFollowing && current.length >= GUEST_FOLLOWS_MAX) return { error: GUEST_LIMIT_ERROR }
    const kept = await writeGuestFollows(
      isFollowing ? current.filter((id) => id !== groupId) : [...current, groupId],
    )
    return { guestTotal: kept.length }
  }

  if (isFollowing) {
    const { error } = await supabase
      .from('user_follows')
      .delete()
      .eq('user_id', user.id)
      .eq('group_id', groupId)
    if (error) throw error
  } else {
    const { error } = await supabase
      .from('user_follows')
      .insert({ user_id: user.id, group_id: groupId })
    if (error) throw error
    // Jalons d'activation (1er / 3e follow) — dédup 'once' côté product_events.
    await trackFollowMilestones(user.id)
  }

  revalidatePath('/')
  revalidatePath('/groups')
  return { guestTotal: null }
}

/** Suit plusieurs groupes d'un coup (onboarding). Idempotent (ignore les doublons). */
export async function followMany(groupIds: string[]): Promise<FollowResult> {
  if (groupIds.length === 0) return { guestTotal: null }
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    const wanted = new Set([...(await readGuestFollows()), ...groupIds])
    if (wanted.size > GUEST_FOLLOWS_MAX) return { error: GUEST_LIMIT_ERROR }
    return { guestTotal: (await writeGuestFollows([...wanted])).length }
  }

  const rows = groupIds.map((group_id) => ({ user_id: user.id, group_id }))
  const { error } = await supabase
    .from('user_follows')
    .upsert(rows, { onConflict: 'user_id,group_id', ignoreDuplicates: true })
  if (error) throw error
  await trackFollowMilestones(user.id)

  revalidatePath('/')
  revalidatePath('/groups')
  return { guestTotal: null }
}
