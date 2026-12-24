'use server'

import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { isAdmin } from '@/lib/auth/admin'
import { trackEvent } from '@/lib/analytics/track'
import { createServiceClient } from '@/lib/supabase/service'
import type { PlainMessage } from '@/lib/i18n/translate'
import { BODY_MAX, BODY_MIN, FEEDBACK_KINDS, type FeedbackKind } from './kinds'
import { senderKey } from './sender'

export type FeedbackState = { error: PlainMessage } | { ok: true } | null

const DAILY_CAP = 5
const FAILED = { error: 'Could not send feedback. Try again later.' } as const
const LIMIT = { error: 'Daily feedback limit reached — thanks, come back tomorrow!' } as const

export async function submitFeedback(
  _prev: FeedbackState,
  formData: FormData,
): Promise<FeedbackState> {
  // Champ invisible rempli : un robot. On lui dit merci, et on jette.
  if (formData.get('website')) return { ok: true }

  const kind = FEEDBACK_KINDS.find((k) => k === formData.get('kind'))
  if (!kind) return FAILED
  const body = String(formData.get('body') ?? '').trim()
  if (body.length < BODY_MIN) return { error: `Tell us a bit more (min ${BODY_MIN} characters).` }
  if (body.length > BODY_MAX) return { error: `Keep it under ${BODY_MAX} characters.` }
  const page = String(formData.get('page') ?? '').slice(0, 200) || null

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return submitAnonymously({ kind, body, page })

  const { data: allowed, error: rateErr } = await supabase.rpc('consume_rate_limit', {
    p_action: 'feedback',
    p_max: DAILY_CAP,
    p_window_seconds: 24 * 60 * 60,
  })
  if (rateErr) return FAILED
  if (!allowed) return LIMIT

  const { error } = await supabase.from('feedback').insert({ user_id: user.id, kind, body, page })
  if (error) return FAILED
  await trackEvent('feedback_submitted', { userId: user.id, props: { kind } })
  return { ok: true }
}

/** Sans compte : la base compte et écrit d'un seul geste (0084). */
async function submitAnonymously(message: {
  kind: FeedbackKind
  body: string
  page: string | null
}): Promise<FeedbackState> {
  // Posé par Vercel, qui écrase ce que le visiteur aurait envoyé.
  const ip = (await headers()).get('x-real-ip')
  const secret = process.env.CRON_SECRET
  if (!ip || !secret) return FAILED

  const { data: accepted, error } = await createServiceClient().rpc('submit_anonymous_feedback', {
    p_kind: message.kind,
    p_body: message.body,
    p_page: message.page ?? '',
    p_sender: senderKey(ip, secret),
  })
  if (error) {
    console.error('[feedback] anonyme :', error.message)
    return FAILED
  }
  if (!accepted) return LIMIT
  await trackEvent('feedback_submitted', { props: { kind: message.kind } })
  return { ok: true }
}

export interface FeedbackRow {
  id: string
  kind: string
  body: string
  page: string | null
  status: string
  created_at: string
  username: string | null
}

/** Liste admin (service role — la table n'a pas de policy SELECT). */
export async function getFeedbackList(): Promise<FeedbackRow[]> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || !isAdmin(user.email)) return []

  const svc = createServiceClient()
  const { data } = await svc
    .from('feedback')
    .select('id, kind, body, page, status, created_at, user_id')
    .order('created_at', { ascending: false })
    .limit(200)
  if (!data || data.length === 0) return []

  const userIds = [...new Set(data.flatMap((f) => f.user_id ?? []))]
  const { data: profiles } = await svc.from('profiles').select('id, username').in('id', userIds)
  const nameById = new Map((profiles ?? []).map((p) => [p.id, p.username]))
  return data.map((f) => ({
    id: f.id,
    kind: f.kind,
    body: f.body,
    page: f.page,
    status: f.status,
    created_at: f.created_at,
    username: (f.user_id && nameById.get(f.user_id)) || null,
  }))
}

export async function markFeedbackRead(id: string): Promise<void> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || !isAdmin(user.email)) return
  const { error } = await createServiceClient()
    .from('feedback')
    .update({ status: 'read' })
    .eq('id', id)
  if (error) console.error(`markFeedbackRead(${id}) failed: ${error.message}`)
}
