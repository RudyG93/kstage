import { loadRanking } from '@/lib/sources/popularity'
import type { ServiceClient } from '@/lib/supabase/service'

type WithId = { id: string }

/** Les plus suivis sur KStage d'abord, puis les plus connus sur YouTube. */
export async function byInterest(
  supabase: ServiceClient,
): Promise<(a: WithId, b: WithId) => number> {
  const [fans, follows] = await Promise.all([
    loadRanking(supabase),
    supabase.rpc('group_follow_counts'),
  ])
  const followers = new Map((follows.data ?? []).map((row) => [row.group_id, row.follows]))
  const of = (counts: Map<string, number>, { id }: WithId) => counts.get(id) ?? 0
  return (a, b) => of(followers, b) - of(followers, a) || of(fans, b) - of(fans, a)
}
