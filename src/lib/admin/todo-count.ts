import { createServiceClient } from '@/lib/supabase/service'

/** Tout ce qui attend une décision : la pastille « À faire ». */
export async function getTodoCount(): Promise<number> {
  const admin = createServiceClient()
  const head = { count: 'exact' as const, head: true }
  const counts = await Promise.all([
    admin.from('feedback').select('id', head).eq('status', 'new'),
    admin.from('debut_candidates').select('id', head).eq('status', 'pending'),
    admin.from('lineup_unmatched').select('name_norm', head).eq('status', 'pending'),
    admin.from('comment_report').select('id', head).eq('status', 'open'),
  ])
  return counts.reduce((total, { count }) => total + (count ?? 0), 0)
}
