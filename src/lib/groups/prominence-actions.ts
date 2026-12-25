'use server'

import { revalidatePath, revalidateTag } from 'next/cache'
import { requireAdmin } from '@/lib/auth/require-admin'
import { createServiceClient } from '@/lib/supabase/service'

export type ProminenceChoice = 'auto' | 'front' | 'discreet'

/** Au premier plan ou discret, à la main. `auto` rend la main au robot (`prominence.ts`). */
export async function setProminence(
  groupId: string,
  choice: ProminenceChoice,
): Promise<{ error: string } | { ok: true }> {
  const gate = await requireAdmin()
  if ('error' in gate) return gate

  const { error } = await createServiceClient()
    .from('groups')
    .update(
      choice === 'auto'
        ? { discreet_locked: false }
        : { discreet_locked: true, discreet: choice === 'discreet' },
    )
    .eq('id', groupId)
  if (error) return { error: 'Le choix n’a pas pu être enregistré.' }

  for (const tag of ['groups', 'events']) revalidateTag(tag, { expire: 0 })
  revalidatePath('/', 'layout')
  return { ok: true }
}
