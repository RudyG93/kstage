'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { requireAdmin } from '@/lib/auth/require-admin'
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

/** Avis traité : il quitte la file « À faire » (administration). */
export async function markFeedbackRead(id: string): Promise<{ error?: string }> {
  const gate = await requireAdmin()
  if ('error' in gate) return gate
  const { error } = await createServiceClient()
    .from('feedback')
    .update({ status: 'read' })
    .eq('id', id)
  if (error) return { error: 'L’avis n’a pas pu être rangé.' }
  revalidatePath('/admin')
  return {}
}
