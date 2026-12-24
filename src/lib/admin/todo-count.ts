import { countQueues } from '@/lib/debuts/queue'
import { createServiceClient } from '@/lib/supabase/service'

/** Tout ce qui attend une décision : la pastille « À faire ». */
export async function getTodoCount(): Promise<number> {
  const admin = createServiceClient()
  const head = { count: 'exact' as const, head: true }
  const [queues, ...counts] = await Promise.all([
    countQueues(),
    admin.from('feedback').select('id', head).eq('status', 'new'),
    admin.from('comment_report').select('id', head).eq('status', 'open'),
    admin.from('groups').select('id', head).is('image_url', null),
  ])
  return counts.reduce((total, { count }) => total + (count ?? 0), queues)
}
