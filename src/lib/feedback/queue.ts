import { createServiceClient } from '@/lib/supabase/service'

export interface FeedbackRow {
  id: string
  kind: string
  body: string
  page: string | null
  created_at: string
  /** Absent : envoyé sans compte. */
  username: string | null
}

/** Les avis reçus, du plus récent au plus ancien. Service role : page gardée. */
export async function getFeedback(status: 'new' | 'read'): Promise<FeedbackRow[]> {
  const supabase = createServiceClient()
  const { data } = await supabase
    .from('feedback')
    .select('id, kind, body, page, created_at, user_id')
    .eq('status', status)
    .order('created_at', { ascending: false })
    .limit(status === 'new' ? 100 : 20)
  if (!data?.length) return []

  const userIds = [...new Set(data.flatMap((row) => row.user_id ?? []))]
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, username')
    .in('id', userIds)
  const names = new Map((profiles ?? []).map((profile) => [profile.id, profile.username]))
  return data.map(({ user_id, ...row }) => ({
    ...row,
    username: (user_id && names.get(user_id)) || null,
  }))
}
