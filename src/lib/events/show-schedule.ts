import { cache } from 'react'
import { createPublicClient } from '@/lib/supabase/public'
import { kstDayKey } from './date'

export interface ShowSchedule {
  /** Jours sans émission. */
  off: { show_title: string; kst_day: string }[]
  /** Épisodes déjà connus, par la grille du diffuseur ou par leur programme. */
  episodes: { show_title: string; kst_day: string; start_at: string }[]
}

/** Ce qu'on sait des prochaines émissions. Le reste n'est que le créneau habituel. */
export const getShowSchedule = cache(async (): Promise<ShowSchedule> => {
  const supabase = createPublicClient()
  const today = kstDayKey(new Date().toISOString())
  const [off, episodes] = await Promise.all([
    supabase.from('show_preemptions').select('show_title, kst_day').gte('kst_day', today),
    supabase.from('show_episodes').select('show_title, kst_day, start_at').gte('kst_day', today),
  ])
  if (off.error) throw off.error
  if (episodes.error) throw episodes.error
  return { off: off.data, episodes: episodes.data }
})
