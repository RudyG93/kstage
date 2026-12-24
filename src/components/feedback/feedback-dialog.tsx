'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { BugIcon, CalendarX2Icon, FlagIcon, LightbulbIcon, MessageSquarePlus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { submitFeedback, type FeedbackState } from '@/lib/feedback/actions'
import { BODY_MAX, BODY_MIN, type FeedbackKind } from '@/lib/feedback/kinds'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

const TOPICS = [
  {
    kind: 'data',
    Icon: CalendarX2Icon,
    label: 'Something is wrong or missing',
    hint: 'A date, a group, a clip',
    placeholder: 'What should it say? A link helps.',
  },
  {
    kind: 'bug',
    Icon: BugIcon,
    label: 'Something doesn’t work',
    hint: 'A page, a button, the display',
    placeholder: 'What did you do, and what happened?',
  },
  {
    kind: 'idea',
    Icon: LightbulbIcon,
    label: 'I have an idea',
    hint: 'Something you miss on KStage',
    placeholder: 'What would you like to see?',
  },
] as const satisfies readonly { kind: FeedbackKind; [key: string]: unknown }[]

/**
 * « Un avis ? » : trois sujets, un message, envoyé avec ou sans compte.
 *
 * `report` : le lien posé sur les pages de données (groupe, épisode…). Le sujet
 * est déjà choisi et la page jointe : il ne reste qu'à écrire.
 */
export function FeedbackDialog({
  report = false,
  className,
}: {
  report?: boolean
  className?: string
}) {
  const t = useT()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<FeedbackKind | null>(report ? 'data' : null)
  // Contrôlé : React vide un formulaire après l'envoi, même quand il a échoué.
  const [body, setBody] = useState('')
  const length = body.trim().length
  const [withPage, setWithPage] = useState(true)
  const lastHandled = useRef<FeedbackState>(null)
  const [state, formAction, pending] = useActionState<FeedbackState, FormData>(submitFeedback, null)
  const topic = TOPICS.find((option) => option.kind === kind)

  useEffect(() => {
    if (state && state !== lastHandled.current && 'ok' in state) {
      lastHandled.current = state
      setOpen(false)
      setBody('')
      toast.success(t('Thank you! Every message is read.'))
    }
  }, [state, t])

  const TriggerIcon = report ? FlagIcon : MessageSquarePlus

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <button
        type="button"
        // Dans le menu du header, ouvrir la fenêtre referme le menu.
        data-close-menu
        onClick={() => setOpen(true)}
        className={cn(
          'text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 inline-flex cursor-pointer items-center gap-1.5 rounded-sm transition-colors outline-none focus-visible:ring-2',
          className,
        )}
      >
        <TriggerIcon className="size-3.5" aria-hidden />
        {report ? t('Something wrong on this page?') : t('Feedback')}
      </button>

      <DialogContent className="p-5">
        <DialogTitle>{t('Tell us')}</DialogTitle>
        <form action={formAction} className="mt-4 space-y-4">
          <input type="hidden" name="kind" value={kind ?? ''} />
          <input type="hidden" name="page" value={withPage ? pathname : ''} />
          {/* Un piège : les robots remplissent tous les champs, les gens ne le voient pas. */}
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden
            className="absolute -left-[9999px] size-px"
          />

          <div role="radiogroup" aria-label={t('What is it about?')} className="space-y-2">
            {TOPICS.map((option) => (
              <button
                key={option.kind}
                type="button"
                role="radio"
                aria-checked={kind === option.kind}
                onClick={() => setKind(option.kind)}
                className={cn(
                  'focus-visible:ring-ring/50 flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors outline-none focus-visible:ring-2',
                  kind === option.kind ? 'border-primary bg-primary/10' : 'hover:bg-hover',
                )}
              >
                <option.Icon
                  className={cn(
                    'size-5 shrink-0',
                    kind === option.kind ? 'text-primary' : 'text-muted-foreground',
                  )}
                  aria-hidden
                />
                <span>
                  <span className="block text-sm font-semibold">{t(option.label)}</span>
                  <span className="text-muted-foreground block text-xs">{t(option.hint)}</span>
                </span>
              </button>
            ))}
          </div>

          {topic && (
            <>
              <div>
                <textarea
                  name="body"
                  required
                  rows={4}
                  minLength={BODY_MIN}
                  maxLength={BODY_MAX}
                  aria-label={t('Your message')}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder={t(topic.placeholder)}
                  className="bg-secondary focus-visible:ring-primary/50 block w-full resize-y rounded-lg border px-3 py-2 text-base outline-none focus-visible:ring-2 md:text-sm"
                />
                {length > BODY_MAX * 0.8 && (
                  <p className="tabular text-muted-foreground mt-1 text-right text-xs">
                    {length}/{BODY_MAX}
                  </p>
                )}
              </div>

              {pathname !== '/' && (
                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={withPage}
                    onChange={(e) => setWithPage(e.target.checked)}
                    className="accent-primary size-4"
                  />
                  <span className="text-muted-foreground min-w-0 truncate">
                    {t('It’s about this page: {page}', { page: pathname })}
                  </span>
                </label>
              )}

              {state && 'error' in state && (
                <p className="text-destructive text-sm" role="alert">
                  {t(state.error)}
                </p>
              )}

              <Button type="submit" disabled={pending || length < BODY_MIN} className="h-11 w-full">
                {pending ? t('Sending…') : t('Send')}
              </Button>
            </>
          )}
        </form>
      </DialogContent>
    </Dialog>
  )
}
