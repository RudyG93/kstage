import { cookies } from 'next/headers'
import { SaveGroupsPrompt } from '@/components/home/save-groups-prompt'
import { ReminderPrompt } from '@/components/notifications/reminder-prompt'
import { REMINDERS_LATER_COOKIE } from '@/lib/notifications/later-cookie'
import { createClient } from '@/lib/supabase/server'
import { getViewer } from '@/lib/supabase/viewer'

/**
 * L'étape qui manque au visiteur pour recevoir ses rappels : un compte, puis
 * les notifications, puis plus rien. Décidé côté serveur pour que la page ne
 * bouge pas une fois affichée.
 */
export async function ReminderSlot() {
  const { user } = await getViewer()
  if (!user) return <SaveGroupsPrompt />
  if ((await cookies()).has(REMINDERS_LATER_COOKIE)) return null

  const supabase = await createClient()
  const { count, error } = await supabase
    .from('push_subscriptions')
    .select('endpoint', { count: 'exact', head: true })
    .eq('user_id', user.id)
  // Dans le doute, se taire : ne pas proposer d'activer ce qui l'est déjà.
  if (error || count === null || count > 0) return null
  return <ReminderPrompt />
}
