'use client'

import { useActionState, useEffect, useId, useRef, useState } from 'react'
import { postComment, type CommentState } from '@/lib/comments/actions'
import { BODY_MAX } from '@/lib/comments/validation'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

interface Props {
  /** Cible MV (event). Exactement une des deux cibles avec episodeId. */
  eventId?: string
  /** Cible épisode de music show. */
  episodeId?: string
  /** Slug MV pour la revalidation /mv/[slug] (cible event). */
  slug?: string
  /** Chemin /show/... à revalider (cible épisode). */
  path?: string
  parentId?: string | null
  /** Focus le textarea au mount via ref (pas via prop autoFocus, qui a11y-warn). */
  focusOnMount?: boolean
  onCancel?: () => void
  placeholder?: string
}

/**
 * Compose un nouveau commentaire (root si parentId vide, sinon reply).
 * `onCancel` rendu en bouton si fourni (utilisé pour fermer le reply form inline).
 *
 * Reset auto du textarea après succès. Compteur de chars en aria-live.
 */
export function CommentCompose({
  eventId = '',
  episodeId = '',
  slug = '',
  path = '',
  parentId,
  focusOnMount,
  onCancel,
  placeholder,
}: Props) {
  const t = useT()
  const [state, formAction, pending] = useActionState<CommentState, FormData>(postComment, null)
  const formRef = useRef<HTMLFormElement>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const [chars, setChars] = useState(0)
  // Le composer occupait ~200 px de haut sur mobile pour un champ vide, en
  // tête de discussion. Il tient sur une ligne tant qu'on ne s'en sert pas —
  // c'est ce que font YouTube et Instagram, et ça rend la discussion visible
  // sans faire défiler.
  const [expanded, setExpanded] = useState(Boolean(focusOnMount))
  const lastHandledState = useRef<CommentState>(null)
  const fieldId = useId()

  // Post-submit reset : on déclenche depuis l'effet seulement quand le `state`
  // change vers un nouveau succès, et on guard avec un ref pour ne pas re-fire
  // sur les renders suivants. `react-hooks/set-state-in-effect` lint accepte
  // ce pattern guard-once.
  useEffect(() => {
    if (state && state !== lastHandledState.current && 'ok' in state && state.ok) {
      lastHandledState.current = state
      formRef.current?.reset()
      setChars(0)
      setExpanded(false)
      onCancel?.()
    }
  }, [state, onCancel])

  useEffect(() => {
    if (focusOnMount) taRef.current?.focus()
  }, [focusOnMount])

  const tooLong = chars > BODY_MAX
  return (
    <form ref={formRef} action={formAction} className="space-y-2">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="episodeId" value={episodeId} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="path" value={path} />
      {parentId && <input type="hidden" name="parentId" value={parentId} />}
      {/* Le placeholder ne fait pas un nom accessible : il disparaît à la
          première frappe, et le champ redevient anonyme au lecteur d'écran. */}
      <label htmlFor={fieldId} className="sr-only">
        {parentId ? t('Write a reply') : t('Write a comment')}
      </label>
      <textarea
        id={fieldId}
        ref={taRef}
        name="body"
        required
        rows={expanded ? 3 : 1}
        maxLength={BODY_MAX + 100}
        placeholder={placeholder ?? t('Share your thoughts…')}
        onFocus={() => setExpanded(true)}
        onChange={(e) => setChars(e.target.value.length)}
        className={cn(
          'border-border bg-background focus-visible:ring-primary/50 w-full resize-y rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-2',
          tooLong && 'border-destructive',
        )}
      />
      <div
        className={cn('items-center justify-between gap-3 text-xs', expanded ? 'flex' : 'hidden')}
      >
        {/* Le compteur ne s'affiche qu'à l'approche de la limite : « 0/2000 »
            sous un champ vide n'apprend rien. Annoncé seulement au dépassement
            — en aria-live permanent, il criait un nombre à chaque frappe. */}
        <span
          aria-hidden={!tooLong}
          aria-live={tooLong ? 'polite' : 'off'}
          className={cn(
            'text-muted-foreground tabular-nums',
            tooLong && 'text-destructive',
            chars < BODY_MAX * 0.8 && 'invisible',
          )}
        >
          {chars}/{BODY_MAX}
        </span>
        <div className="flex items-center gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="hover:text-foreground text-muted-foreground min-h-8 rounded-md px-2 py-1"
            >
              {t('Cancel')}
            </button>
          )}
          {/* `aria-disabled` et non `disabled` : désactiver le bouton pendant
              la soumission le sort de l'ordre de tabulation, et le focus
              retombe au <body> — au lecteur d'écran, on perd sa place. */}
          <button
            type="submit"
            aria-disabled={pending || chars === 0 || tooLong}
            onClick={(e) => {
              if (pending || chars === 0 || tooLong) e.preventDefault()
            }}
            className="bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-primary/50 min-h-8 rounded-md px-3 py-1 font-medium outline-none focus-visible:ring-2 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
          >
            {pending ? t('Posting…') : parentId ? t('Reply') : t('Post')}
          </button>
        </div>
      </div>
      {/* Poster, éditer et supprimer étaient muets : rien n'annonçait le
          succès, et le formulaire disparaissait simplement. */}
      <p aria-live="polite" className="sr-only">
        {pending
          ? t('Posting your comment')
          : state && 'ok' in state
            ? parentId
              ? t('Reply posted')
              : t('Comment posted')
            : ''}
      </p>
      {state && 'error' in state && (
        <p className="text-destructive text-xs" role="alert">
          {t(state.error)}
        </p>
      )}
    </form>
  )
}
