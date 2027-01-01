import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { Database } from '@/types/database'
import type { Person } from './owners'

/** Toutes les chaînes YouTube que nos robots lisent, et pour qui. */
export const loadChannels = (supabase: SupabaseClient<Database>) =>
  fetchAllRows((from, to) =>
    supabase
      .from('sources')
      .select('id, group_id, channel_id, url, subscriber_count, last_deep_scan_at')
      .eq('type', 'youtube_api')
      .not('group_id', 'is', null)
      .order('id')
      .range(from, to),
  )

/** Qui est dans quel groupe. */
export const loadPeople = (supabase: SupabaseClient<Database>): Promise<Person[]> =>
  fetchAllRows<Person>((from, to) =>
    supabase.from('members').select('id, group_id, canonical_id').order('id').range(from, to),
  )
