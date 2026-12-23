'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { parseCommentInput, parseCommentId, parseEditInput, parseVoteInput } from './validation'
import { getCommentEditHistory, type CommentEdit } from './queries'
import type { PlainMessage } from '@/lib/i18n/translate'

export type CommentState = { error: PlainMessage } | { ok: true; commentId?: string } | null

// Rate-limit anti-spam : max 5 commentaires par fenêtre de 60 s par user.
// Check atomique côté DB (RPC consume_rate_limit, advisory lock) — un burst
// parallèle ne peut pas dépasser le cap, contrairement à l'ancien count+insert.
const COMMENT_RATE_WINDOW_SECONDS = 60
const COMMENT_RATE_MAX = 5
// Le signalement était la seule écriture SANS limite : un compte pouvait
// noyer la file de modération d'un signalement par commentaire du site.
// Plus large que le commentaire — signaler plusieurs messages d'un même fil
// abusif est légitime — mais borné.
const REPORT_RATE_WINDOW_SECONDS = 300
const REPORT_RATE_MAX = 20

function revalidateSlug(formData: FormData) {
  const slug = String(formData.get('slug') ?? '').trim()
  // Whitelist anti revalidatePath arbitraire (pattern rating-actions:47).
  if (/^[a-z0-9-]+$/.test(slug)) revalidatePath(`/mv/${slug}`)
  // Page épisode de music show (Lot N 2026-07-17) — même principe whitelist.
  const path = String(formData.get('path') ?? '').trim()
  if (/^\/show\/[a-z0-9-]+\/\d{4}-\d{2}-\d{2}$/.test(path)) revalidatePath(path)
}

/** Post un commentaire (root si parentId vide, sinon reply). */
export async function postComment(_prev: CommentState, formData: FormData): Promise<CommentState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const parsed = parseCommentInput({
    eventId: String(formData.get('eventId') ?? ''),
    episodeId: String(formData.get('episodeId') ?? ''),
    parentId: String(formData.get('parentId') ?? ''),
    body: String(formData.get('body') ?? ''),
  })
  if ('error' in parsed) return { error: parsed.error }

  // Compte OAuth qui a quitté l'onboarding avant de choisir son pseudo : son
  // commentaire s'afficherait signé « unknown ».
  const { data: profile } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle()
  if (!profile?.username) return { error: 'Pick a username in Account settings before commenting.' }

  const { data: allowed, error: rateErr } = await supabase.rpc('consume_rate_limit', {
    p_action: 'comment',
    p_max: COMMENT_RATE_MAX,
    p_window_seconds: COMMENT_RATE_WINDOW_SECONDS,
  })
  if (rateErr) return { error: 'Could not post your comment. Please try again.' }
  if (!allowed) {
    return { error: 'You are commenting too fast. Please wait a moment.' }
  }

  const { data, error } = await supabase
    .from('comments')
    .insert({
      event_id: parsed.value.eventId,
      // Omis quand null : le chemin MV reste valide même si la migration 0060
      // (colonne episode_id) n'est pas encore appliquée.
      ...(parsed.value.episodeId ? { episode_id: parsed.value.episodeId } : {}),
      parent_id: parsed.value.parentId,
      user_id: user.id,
      body: parsed.value.body,
    })
    .select('id')
    .single()
  if (error) return { error: 'Could not post your comment. Please try again.' }

  revalidateSlug(formData)
  return { ok: true, commentId: data.id }
}

/** Edit body d'un comment own (non soft-deleted). RLS double-check via policy update. */
export async function editComment(_prev: CommentState, formData: FormData): Promise<CommentState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const parsed = parseEditInput({
    commentId: String(formData.get('commentId') ?? ''),
    body: String(formData.get('body') ?? ''),
  })
  if ('error' in parsed) return { error: parsed.error }

  // Archive l'ancien body avant l'update (pour "View history"), si modifié.
  const { data: current } = await supabase
    .from('comments')
    .select('body')
    .eq('id', parsed.value.commentId)
    .eq('user_id', user.id)
    .is('deleted_at', null)
    .maybeSingle()

  const { error } = await supabase
    .from('comments')
    .update({ body: parsed.value.body, updated_at: new Date().toISOString() })
    .eq('id', parsed.value.commentId)
    .eq('user_id', user.id)
    .is('deleted_at', null)
  if (error) return { error: 'Could not save your edit. Please try again.' }

  if (current && current.body !== parsed.value.body) {
    // Best-effort : l'échec d'archivage ne bloque pas l'édition.
    await supabase.from('comment_edit_history').insert({
      comment_id: parsed.value.commentId,
      user_id: user.id,
      previous_body: current.body,
    })
  }

  revalidateSlug(formData)
  return { ok: true, commentId: parsed.value.commentId }
}

/** Soft-delete : UPDATE deleted_at = now() pour préserver les enfants. */
export async function deleteComment(
  _prev: CommentState,
  formData: FormData,
): Promise<CommentState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const parsed = parseCommentId({ commentId: String(formData.get('commentId') ?? '') })
  if ('error' in parsed) return { error: parsed.error }

  const { error } = await supabase
    .from('comments')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', parsed.value.commentId)
    .eq('user_id', user.id)
    .is('deleted_at', null)
  if (error) return { error: 'Could not delete your comment. Please try again.' }

  revalidateSlug(formData)
  return { ok: true, commentId: parsed.value.commentId }
}

/**
 * Vote +1 / -1. Toggle si même valeur déjà en DB (DELETE).
 * Sinon upsert sur la PK composite (user_id, comment_id).
 */
export async function voteComment(_prev: CommentState, formData: FormData): Promise<CommentState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const parsed = parseVoteInput({
    commentId: String(formData.get('commentId') ?? ''),
    value: String(formData.get('value') ?? ''),
  })
  if ('error' in parsed) return { error: parsed.error }
  const { commentId, value } = parsed.value

  // Le score d'un commentaire est un signal SOCIAL : son auteur n'en est pas
  // une source. La policy RLS le refuse depuis 0067 ; ici on le dit en clair
  // plutot que de laisser remonter une erreur de base.
  const { data: cible } = await supabase
    .from('comments')
    .select('user_id')
    .eq('id', commentId)
    .maybeSingle()
  if (cible?.user_id === user.id) return { error: 'You cannot vote on your own comment.' }

  const { data: existing } = await supabase
    .from('comment_votes')
    .select('value')
    .eq('user_id', user.id)
    .eq('comment_id', commentId)
    .maybeSingle()

  if (existing?.value === value) {
    // Toggle : retirer le vote.
    const { error } = await supabase
      .from('comment_votes')
      .delete()
      .eq('user_id', user.id)
      .eq('comment_id', commentId)
    if (error) return { error: 'Could not toggle your vote. Please try again.' }
  } else {
    const { error } = await supabase
      .from('comment_votes')
      .upsert(
        { user_id: user.id, comment_id: commentId, value },
        { onConflict: 'user_id,comment_id' },
      )
    if (error) return { error: 'Could not save your vote. Please try again.' }
  }

  revalidateSlug(formData)
  return { ok: true, commentId }
}

/** Server action : historique d'édition d'un commentaire (pour "View history"). */
export async function fetchEditHistory(commentId: string): Promise<CommentEdit[]> {
  const parsed = parseCommentId({ commentId })
  if ('error' in parsed) return []
  return getCommentEditHistory(parsed.value.commentId)
}

/** Signale un commentaire (modération admin via `/admin/reports`). */
export async function reportComment(
  commentId: string,
  reason: string,
): Promise<{ error: PlainMessage } | { ok: true }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const parsed = parseCommentId({ commentId })
  if ('error' in parsed) return { error: parsed.error }

  const { data: autorise, error: rateErr } = await supabase.rpc('consume_rate_limit', {
    p_action: 'comment_report',
    p_max: REPORT_RATE_MAX,
    p_window_seconds: REPORT_RATE_WINDOW_SECONDS,
  })
  if (rateErr) return { error: 'Could not submit your report. Please try again.' }
  if (!autorise) return { error: 'Too many reports at once. Please wait a moment.' }

  const { error } = await supabase.from('comment_report').insert({
    comment_id: parsed.value.commentId,
    reporter_id: user.id,
    reason: reason.trim().slice(0, 500) || null,
  })
  // unique(comment_id, reporter_id) : déjà signalé → on considère ça OK.
  if (error && !/duplicate key|unique/i.test(error.message)) {
    return { error: 'Could not submit your report. Please try again.' }
  }
  return { ok: true }
}
