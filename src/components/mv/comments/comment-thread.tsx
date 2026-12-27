'use client'

import { useActionState, useEffect, useId, useRef, useState, useTransition } from 'react'
import Link from '@/components/ui/link'
import { ChevronDown, ChevronRight, CornerDownRight } from 'lucide-react'
import { toast } from 'sonner'
import {
  deleteComment,
  editComment,
  fetchEditHistory,
  reportComment,
  type CommentState,
} from '@/lib/comments/actions'
import { BODY_MAX } from '@/lib/comments/validation'
import type { CommentEdit } from '@/lib/comments/queries'
import { relativeTime } from '@/lib/events/date'
import { Avatar } from '@/components/avatar'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { CommentCompose } from './comment-compose'
import { VoteButtons } from './vote-buttons'
import type { CommentNode } from '@/lib/comments/tree'
import { useT } from '#i18n'
import { INTL_LOCALES, type Locale } from '@/lib/i18n/config'

interface Target {
  eventId?: string
  episodeId?: string
  /** Revalidation : slug MV (/mv/[slug]) OU chemin /show/... complet. */
  slug?: string
  path?: string
}

interface Props extends Target {
  node: CommentNode
  viewerId: string | null
  isAuthed: boolean
  /** Note posée par chaque auteur sur cet event → badge amber. */
  ratingsByUser?: Record<string, number>
}

/** Date absolue, pour le `title` d'un horodatage relatif. */
const fullDate = (iso: string, locale: Locale) =>
  new Intl.DateTimeFormat(INTL_LOCALES[locale], { dateStyle: 'long', timeStyle: 'short' }).format(
    new Date(iso),
  )

/**
 * Un FIL : sa tête, puis ses réponses à plat.
 *
 * Le rendu n'est plus récursif. L'imbrication coûtait 28 px par niveau — une
 * colonne de texte de 155 px au plancher sur un écran de 375 px — et chaque
 * niveau cachait ses réponses derrière un clic. `buildCommentThreads` ramène
 * toute la descendance à un seul niveau, et « → @destinataire » porte le
 * contexte que l'indentation portait avant.
 */
export function CommentThread({
  node,
  eventId = '',
  episodeId = '',
  slug = '',
  path = '',
  viewerId,
  isAuthed,
  ratingsByUser = {},
}: Props) {
  const t = useT()
  const [collapsed, setCollapsed] = useState(false)
  // À QUI on répond, pas seulement « on répond ». Dans un fil à plat, c'est
  // cette cible qui produit le « → @destinataire » de la réponse : sans elle,
  // répondre à une réponse perdait le contexte que l'imbrication portait.
  const [replyingTo, setReplyingTo] = useState<CommentNode | null>(null)
  const replyCount = node.replies.filter((r) => !r.deleted_at).length
  const target: Target = { eventId, episodeId, slug, path }

  return (
    <article
      className="border-border/70 bg-card/40 rounded-lg border"
      aria-label={t('Thread started by {name}', { name: node.author?.username ?? '?' })}
    >
      <div className="p-3">
        <CommentItem
          node={node}
          slug={slug}
          path={path}
          viewerId={viewerId}
          isAuthed={isAuthed}
          ratingsByUser={ratingsByUser}
          onReply={setReplyingTo}
          isHead
          replyCount={replyCount}
          collapsed={collapsed}
          onToggle={() => setCollapsed((v) => !v)}
        />
      </div>

      {!collapsed && (replyCount > 0 || replyingTo) && (
        <div className="border-border/70 space-y-3 border-t px-3 py-3 pl-9">
          {node.replies.map((r) => (
            <CommentItem
              key={r.id}
              node={r}
              slug={slug}
              path={path}
              viewerId={viewerId}
              isAuthed={isAuthed}
              ratingsByUser={ratingsByUser}
              onReply={setReplyingTo}
            />
          ))}

          {replyingTo && (
            <CommentCompose
              {...target}
              // Le parent RÉEL est enregistré en base : le rendu est plat, la
              // donnée reste un arbre. Rebasculer vers un rendu imbriqué ne
              // demanderait aucune migration.
              parentId={replyingTo.id}
              focusOnMount
              onCancel={() => setReplyingTo(null)}
              placeholder={t('Reply to {name}…', { name: replyingTo.author?.username ?? '?' })}
            />
          )}
        </div>
      )}
    </article>
  )
}

/** Une ligne de commentaire — tête de fil ou réponse. */
function CommentItem({
  node,
  slug = '',
  path = '',
  viewerId,
  isAuthed,
  ratingsByUser = {},
  onReply,
  isHead = false,
  replyCount = 0,
  collapsed = false,
  onToggle,
}: {
  node: CommentNode
  slug?: string
  path?: string
  viewerId: string | null
  isAuthed: boolean
  ratingsByUser?: Record<string, number>
  onReply: (target: CommentNode) => void
  isHead?: boolean
  replyCount?: number
  collapsed?: boolean
  onToggle?: () => void
}) {
  const t = useT()
  const [editing, setEditing] = useState(false)
  const [history, setHistory] = useState(false)
  const authorRating = ratingsByUser[node.user_id]
  const isOwn = viewerId === node.user_id
  const removed = Boolean(node.deleted_at)
  const edited =
    !removed && new Date(node.updated_at).getTime() - new Date(node.created_at).getTime() > 5_000
  const username = node.author?.username ?? null
  const authorName = username ?? 'unknown'
  const bodyId = `comment-body-${node.id}`

  // Un commentaire retiré ne garde qu'une ligne : il n'existe plus que pour
  // porter ses réponses. Avant, il occupait un bloc complet avec avatar et
  // pseudo — et se retrouvait en tête des deux seules pages commentées.
  if (removed) {
    return (
      <div id={`comment-${node.id}`} className="text-faint scroll-mt-20 text-xs italic">
        {t('Comment removed')}
      </div>
    )
  }

  return (
    <div id={`comment-${node.id}`} className="scroll-mt-20">
      <div className="flex items-start gap-2.5">
        {username ? (
          <Link
            href={`/u/${username}`}
            aria-label={t('Profile of {name}', { name: authorName })}
            className="shrink-0"
          >
            <Avatar
              username={username}
              avatarUrl={node.author?.avatar_url ?? null}
              size={isHead ? 28 : 22}
            />
          </Link>
        ) : (
          <span className="shrink-0">
            <Avatar username={authorName} avatarUrl={null} size={isHead ? 28 : 22} />
          </span>
        )}

        <div className="min-w-0 flex-1">
          <header className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            {username ? (
              <Link
                href={`/u/${username}`}
                className="text-foreground font-semibold hover:underline"
              >
                {authorName}
              </Link>
            ) : (
              <span className="text-foreground font-semibold">{authorName}</span>
            )}

            {/* Le destinataire remplace l'indentation : c'est lui qui dit à
                QUI on répond quand tout le fil est au même niveau. */}
            {node.replyTo && (
              <a
                href={`#comment-${node.replyTo.id}`}
                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5"
              >
                <CornerDownRight className="size-3" aria-hidden />
                <span className="sr-only">{t('In reply to')} </span>@
                {node.replyTo.username ?? 'unknown'}
              </a>
            )}

            {authorRating !== undefined && (
              <span
                className="tabular bg-amber/15 text-amber rounded-[4px] px-1 py-0.5 text-[11px] font-bold"
                title={t('Rated this drop {score}/10', { score: authorRating })}
              >
                {authorRating}
              </span>
            )}

            <a
              href={`#comment-${node.id}`}
              className="hover:text-foreground hover:underline"
              title={fullDate(node.created_at, t.locale)}
            >
              <time dateTime={node.created_at}>{relativeTime(node.created_at, t)}</time>
            </a>

            {edited && (
              <button
                type="button"
                onClick={() => setHistory(true)}
                className="hover:text-foreground italic hover:underline"
              >
                {t('edited')}
              </button>
            )}

            {/* Le repli vit dans l'en-tête, à la même place dans les deux
                états : React conserve le bouton, donc le focus ne saute plus
                au <body> à chaque bascule. */}
            {isHead && replyCount > 0 && onToggle && (
              <button
                type="button"
                onClick={onToggle}
                aria-expanded={!collapsed}
                aria-controls={bodyId}
                className="hover:text-foreground ml-auto inline-flex min-h-6 items-center gap-1"
              >
                {collapsed ? (
                  <ChevronRight className="size-3.5" aria-hidden />
                ) : (
                  <ChevronDown className="size-3.5" aria-hidden />
                )}
                {replyCount} {replyCount === 1 ? 'reply' : 'replies'}
              </button>
            )}
          </header>

          {editing ? (
            <div className="mt-1.5">
              <EditForm node={node} slug={slug} path={path} onDone={() => setEditing(false)} />
            </div>
          ) : (
            // `break-words` : sans lui une URL collée sortait de la colonne et
            // donnait une barre de défilement horizontale à toute la page.
            <p className="mt-1 text-sm leading-relaxed break-words whitespace-pre-wrap">
              {node.body}
            </p>
          )}

          {!editing && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <VoteButtons
                commentId={node.id}
                slug={slug}
                path={path}
                initialScore={node.score}
                initialUserVote={node.userVote}
                isAuthed={isAuthed}
                isOwn={isOwn}
              />
              {isAuthed && (
                <button
                  type="button"
                  onClick={() => onReply(node)}
                  className="text-muted-foreground hover:text-foreground min-h-6"
                >
                  {t('Reply')}
                </button>
              )}
              {isOwn ? (
                <>
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="text-muted-foreground hover:text-foreground min-h-6"
                  >
                    {t('Edit')}
                  </button>
                  <DeleteButton commentId={node.id} slug={slug} path={path} />
                </>
              ) : (
                isAuthed && <ReportButton commentId={node.id} />
              )}
            </div>
          )}
        </div>
      </div>

      {/* Ancre du contenu repliable, pour l'aria-controls de l'en-tête. */}
      <span id={bodyId} hidden />

      {history && (
        <HistoryDialog
          commentId={node.id}
          currentBody={node.body}
          onClose={() => setHistory(false)}
        />
      )}
    </div>
  )
}

function ReportButton({ commentId }: { commentId: string }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [pending, startTransition] = useTransition()

  // Dialog stylé plutôt que window.prompt : plusieurs navigateurs mobiles et
  // webviews in-app (Instagram/TikTok) ignorent prompt() sans erreur — le
  // clic « Report » ne produisait alors rien du tout.
  function send() {
    startTransition(async () => {
      const res = await reportComment(commentId, reason)
      if ('error' in res) toast.error(t(res.error))
      else {
        toast.success(t('Thanks — this comment has been reported.'))
        setOpen(false)
        setReason('')
      }
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-muted-foreground hover:text-destructive min-h-6"
      >
        {t('Report')}
      </button>
      {open && (
        <Dialog open onOpenChange={(o) => !o && setOpen(false)}>
          <DialogContent>
            <DialogTitle>{t('Report this comment')}</DialogTitle>
            <label htmlFor={`report-reason-${commentId}`} className="sr-only">
              {t('Reason (optional)')}
            </label>
            <textarea
              id={`report-reason-${commentId}`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('Why are you reporting this comment? (optional)')}
              rows={3}
              maxLength={500}
              className="border-border bg-secondary focus-visible:ring-ring mt-3 w-full resize-none rounded-md border px-2.5 py-1.5 text-sm outline-none focus-visible:ring-2"
            />
            <div className="mt-3 flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setOpen(false)}
                aria-disabled={pending}
              >
                {t('Cancel')}
              </Button>
              <Button type="button" size="sm" onClick={send} aria-disabled={pending}>
                {pending ? t('Reporting…') : t('Report')}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}

function HistoryDialog({
  commentId,
  currentBody,
  onClose,
}: {
  commentId: string
  currentBody: string
  onClose: () => void
}) {
  const t = useT()
  const [history, setHistory] = useState<CommentEdit[] | null>(null)

  useEffect(() => {
    let active = true
    fetchEditHistory(commentId).then((h) => {
      if (active) setHistory(h)
    })
    return () => {
      active = false
    }
  }, [commentId])

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>{t('Edit history')}</DialogTitle>
        <div className="mt-3 max-h-80 space-y-3 overflow-y-auto">
          <div className="border-border/60 rounded-md border p-2">
            <p className="text-muted-foreground mb-1 text-[11px] tracking-wide uppercase">
              {t('Current')}
            </p>
            <p className="text-sm break-words whitespace-pre-wrap">{currentBody}</p>
          </div>
          <p aria-live="polite" className="sr-only">
            {history === null ? t('Loading edit history') : t('Edit history loaded')}
          </p>
          {history === null ? (
            <p className="text-muted-foreground text-sm">{t('Loading…')}</p>
          ) : history.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t('No previous versions.')}</p>
          ) : (
            history.map((h, i) => (
              <div key={i} className="border-border/60 rounded-md border p-2">
                <p className="text-muted-foreground mb-1 text-[11px]">
                  {fullDate(h.edited_at, t.locale)}
                </p>
                <p className="text-muted-foreground text-sm break-words whitespace-pre-wrap">
                  {h.previous_body}
                </p>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function EditForm({
  node,
  slug,
  path,
  onDone,
}: {
  node: CommentNode
  slug: string
  path: string
  onDone: () => void
}) {
  const t = useT()
  const [state, formAction, pending] = useActionState<CommentState, FormData>(editComment, null)
  const [chars, setChars] = useState(node.body.length)
  const tooLong = chars > BODY_MAX
  const lastHandledState = useRef<CommentState>(null)
  const fieldId = useId()

  useEffect(() => {
    if (state && state !== lastHandledState.current && 'ok' in state && state.ok) {
      lastHandledState.current = state
      onDone()
    }
  }, [state, onDone])

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="commentId" value={node.id} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="path" value={path} />
      {/* Le champ n'avait AUCUN nom accessible : ni label, ni aria-label, ni
          placeholder — un lecteur d'écran annonçait « zone d'édition » nue. */}
      <label htmlFor={fieldId} className="sr-only">
        {t('Edit your comment')}
      </label>
      <textarea
        id={fieldId}
        name="body"
        required
        rows={3}
        defaultValue={node.body}
        maxLength={BODY_MAX + 100}
        onChange={(e) => setChars(e.target.value.length)}
        className={cn(
          'border-border bg-background focus-visible:ring-primary/50 w-full resize-y rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-2',
          tooLong && 'border-destructive',
        )}
      />
      <div className="flex items-center justify-between gap-3 text-xs">
        {/* Le compteur n'est annoncé QU'À l'approche de la limite : en
            aria-live permanent, il criait un nombre à chaque frappe. */}
        <span
          className={cn('text-muted-foreground tabular-nums', tooLong && 'text-destructive')}
          aria-hidden={!tooLong}
          aria-live={tooLong ? 'polite' : 'off'}
        >
          {chars}/{BODY_MAX}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onDone}
            className="text-muted-foreground hover:text-foreground min-h-8 rounded-md px-2 py-1"
          >
            {t('Cancel')}
          </button>
          {/* `aria-disabled` et non `disabled` : un bouton désactivé pendant
              la soumission sort de l'ordre de tabulation, et le focus retombe
              au <body>. */}
          <button
            type="submit"
            aria-disabled={pending || chars === 0 || tooLong}
            onClick={(e) => {
              if (pending || chars === 0 || tooLong) e.preventDefault()
            }}
            className="bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-primary/50 min-h-8 rounded-md px-3 py-1 font-medium outline-none focus-visible:ring-2 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
          >
            {pending ? t('Saving…') : t('Save')}
          </button>
        </div>
      </div>
      <p aria-live="polite" className="sr-only">
        {pending ? t('Saving your comment') : state && 'ok' in state ? t('Comment updated') : ''}
      </p>
      {state && 'error' in state && (
        <p className="text-destructive text-xs" role="alert">
          {t(state.error)}
        </p>
      )}
    </form>
  )
}

function DeleteButton({
  commentId,
  slug,
  path,
}: {
  commentId: string
  slug: string
  path: string
}) {
  const t = useT()
  const [state, formAction, pending] = useActionState<CommentState, FormData>(deleteComment, null)
  return (
    <form action={formAction} className="inline">
      <input type="hidden" name="commentId" value={commentId} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="path" value={path} />
      <button
        type="submit"
        aria-disabled={pending}
        className="text-muted-foreground hover:text-destructive min-h-6 aria-disabled:opacity-50"
        onClick={(e) => {
          if (pending || !window.confirm(t('Delete this comment?'))) e.preventDefault()
        }}
      >
        {pending ? t('Deleting…') : t('Delete')}
      </button>
      {state && 'error' in state && (
        <span className="text-destructive ml-2 text-xs" role="alert">
          {t(state.error)}
        </span>
      )}
    </form>
  )
}
