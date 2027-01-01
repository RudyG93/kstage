import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { Database } from '@/types/database'
import { channelOwners, type Channel, type Person } from './owners'

interface ChannelRow extends Channel {
  subscriber_count: number | null
}

/**
 * Abonnés YouTube de chaque artiste, sur SA chaîne. Celle d'un label ne compte pas : HYBE LABELS
 * et ses 83 millions d'abonnés mettaient ses 19 groupes à égalité, devant tout le monde.
 */
export function fansByGroup(
  rows: readonly ChannelRow[],
  people: readonly Person[],
): Map<string, number> {
  const ownerOf = channelOwners(rows, people)
  const fans = new Map<string, number>()
  for (const row of rows) {
    const owner = ownerOf(row)
    if (!owner || !row.subscriber_count) continue
    fans.set(owner, Math.max(fans.get(owner) ?? 0, row.subscriber_count))
  }
  return fans
}

/** Le même compte, lu en base. */
export async function loadFans(supabase: SupabaseClient<Database>): Promise<Map<string, number>> {
  const [channels, people] = await Promise.all([
    fetchAllRows<ChannelRow>((from, to) =>
      supabase
        .from('sources')
        .select('group_id, channel_id, url, subscriber_count')
        // Sans compte encore, la ligne dit tout de même qui lit cette chaîne.
        .not('group_id', 'is', null)
        .order('id')
        .range(from, to),
    ),
    loadPeople(supabase),
  ])
  return fansByGroup(channels, people)
}

export const loadPeople = (supabase: SupabaseClient<Database>): Promise<Person[]> =>
  fetchAllRows<Person>((from, to) =>
    supabase.from('members').select('id, group_id, canonical_id').order('id').range(from, to),
  )
