import { fansByGroup, type ChannelRow } from '@/lib/sources/popularity'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'

type WithId = { id: string }

/** Les plus suivis sur KStage d'abord, puis les plus connus sur YouTube. */
export async function byInterest(
  supabase: ServiceClient,
): Promise<(a: WithId, b: WithId) => number> {
  const [channels, follows] = await Promise.all([
    fetchAllRows<ChannelRow>((from, to) =>
      supabase
        .from('sources')
        .select('group_id, channel_id, url, subscriber_count')
        .not('subscriber_count', 'is', null)
        .order('id')
        .range(from, to),
    ),
    supabase.rpc('group_follow_counts'),
  ])
  const fans = fansByGroup(channels)
  const followers = new Map((follows.data ?? []).map((row) => [row.group_id, row.follows]))
  const of = (counts: Map<string, number>, { id }: WithId) => counts.get(id) ?? 0
  return (a, b) => of(followers, b) - of(followers, a) || of(fans, b) - of(fans, a)
}
