import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { getViewer } from '@/lib/supabase/viewer'
import { readGuestFollows } from './guest'

/**
 * Groupes suivis par le visiteur : ceux de son compte, sinon ceux de son
 * cookie. `cache()` : la sidebar et la page peuvent l'appeler dans le même rendu.
 */
export const getFollowedGroupIds = cache(async (): Promise<Set<string>> => {
  const { user } = await getViewer()
  if (!user) return new Set(await readGuestFollows())

  // Pas de filtre par user_id : la RLS ne laisse voir que les lignes du compte.
  const supabase = await createClient()
  const { data, error } = await supabase.from('user_follows').select('group_id')
  if (error) throw error
  return new Set((data ?? []).map((row) => row.group_id))
})
