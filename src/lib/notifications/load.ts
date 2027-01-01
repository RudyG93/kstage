import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { followsWithSoloists, loadSoloists } from '@/lib/follows/soloists'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { disabledTypesByUser } from './prefs'
import { readersOf } from './readers'

/**
 * Les abonnés aux notifications, et ce qu'on sait d'eux : ce qu'ils suivent, ce qu'ils ont
 * coupé, leur heure et leur langue. Tables lues en entier : à 1 000 lignes, la base s'arrête
 * sans le dire, et les derniers inscrits n'auraient rien reçu.
 */
export async function loadReaders(supabase: SupabaseClient<Database>) {
  const [subscriptions, follows, disabled, settings, soloists] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('push_subscriptions')
        .select('user_id, endpoint, p256dh, auth')
        .order('id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('user_follows')
        .select('user_id, group_id')
        .order('user_id')
        .order('group_id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('user_notification_settings')
        .select('user_id, event_type')
        .eq('enabled', false)
        .eq('channel', 'push')
        .order('id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('account_settings')
        .select('user_id, time_zone, device_time_zone, locale')
        .order('user_id')
        .range(from, to),
    ),
    loadSoloists(supabase),
  ])
  return {
    subscriptions: subscriptions.map(({ user_id, ...device }) => ({ userId: user_id, ...device })),
    followedGroupIds: [...new Set(follows.map(({ group_id }) => group_id))],
    follows: followsWithSoloists(follows, soloists),
    disabledTypes: disabledTypesByUser(disabled),
    ...readersOf(settings),
  }
}
