'use client'

import { useTransition } from 'react'
import { CalendarPlus, Copy, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { enableCalendarFeed, regenerateCalendarFeedToken } from '@/lib/ical/actions'
import { useT } from '#i18n'

/**
 * Feed iCal perso (R3) : abonnement Google/Apple Calendar par URL token.
 * V1 free intégral — un feed « mes groupes suivis » ; les feeds filtrés
 * multi-calendriers sont l'idée premium (BACKLOG).
 */
export function CalendarFeed({
  feedUrl,
  compact = false,
}: {
  feedUrl: string | null
  /** Variante /calendar : le titre dit « your groups », pas « this calendar »
      (le feed est scopé aux follows), et les instructions détaillées restent
      sur /account. */
  compact?: boolean
}) {
  const t = useT()
  const [pending, startTransition] = useTransition()

  function enable() {
    startTransition(async () => {
      try {
        await enableCalendarFeed()
      } catch {
        toast.error(t('Could not enable the calendar feed. Please try again.'))
      }
    })
  }

  function regenerate() {
    // Irréversible pour les calendriers déjà abonnés (l'ancien token meurt,
    // la sync s'arrête sans erreur visible côté Google/Apple) → confirmation.
    if (
      !window.confirm(
        t(
          'Reset the feed URL? Calendars subscribed to the old URL will stop syncing until you re-subscribe with the new one.',
        ),
      )
    )
      return
    startTransition(async () => {
      try {
        await regenerateCalendarFeedToken()
        toast.success(t('New URL generated — the old one no longer works.'))
      } catch {
        toast.error(t('Could not reset the URL. Please try again.'))
      }
    })
  }

  async function copy() {
    if (!feedUrl) return
    try {
      await navigator.clipboard.writeText(feedUrl)
      toast.success(t('Feed URL copied'))
    } catch {
      toast.error(t('Could not copy — select the URL manually.'))
    }
  }

  return (
    <div className="rounded-lg border p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-0.5">
          <p className="text-sm font-medium">
            {compact ? t('Subscribe your groups') : t('Calendar feed')}
          </p>
          <p className="text-muted-foreground text-sm">
            {t('Subscribe from Google or Apple Calendar — your groups’ events, always in sync.')}
          </p>
        </div>
        {!feedUrl && (
          <Button
            type="button"
            size="sm"
            onClick={enable}
            disabled={pending}
            // Nom accessible distinct : PushToggle a déjà un bouton « Enable »
            // dans la même section.
            aria-label={t('Enable calendar feed')}
          >
            <CalendarPlus aria-hidden />
            {pending ? t('Enabling…') : t('Enable')}
          </Button>
        )}
      </div>

      {feedUrl && (
        <div className="mt-3 space-y-2">
          <div className="flex items-center gap-2">
            <input
              readOnly
              value={feedUrl}
              onFocus={(e) => e.currentTarget.select()}
              aria-label={t('Calendar feed URL')}
              className="bg-secondary text-muted-foreground focus-visible:ring-ring/50 w-full truncate rounded-md border px-2.5 py-1.5 text-xs outline-none focus-visible:ring-2"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={copy}
              aria-label={t('Copy feed URL')}
            >
              <Copy aria-hidden />
            </Button>
          </div>
          {/* Deux abonnements EN UN GESTE plutôt qu'une URL à recopier :
              `webcal://` est le schéma que macOS/iOS ouvrent directement dans
              Calendar, et Google a une URL d'ajout dédiée. Le champ reste, pour
              les clients qui n'en veulent pas (Outlook, Thunderbird). */}
          <div className="flex flex-wrap gap-2">
            <a
              href={feedUrl.replace(/^https?:/, 'webcal:')}
              className="border-border hover:bg-hover focus-visible:ring-ring/50 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2"
            >
              {t('Add to Apple Calendar')}
            </a>
            <a
              href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(feedUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="border-border hover:bg-hover focus-visible:ring-ring/50 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2"
            >
              {t('Add to Google Calendar')}
            </a>
          </div>
          {!compact && (
            <p className="text-muted-foreground text-xs">
              {t(
                'Or paste the URL manually — Google Calendar: Settings → Add calendar → From URL. Apple Calendar: File → New Calendar Subscription.',
              )}
            </p>
          )}
          {!compact && (
            <button
              type="button"
              onClick={regenerate}
              disabled={pending}
              className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs underline underline-offset-4"
            >
              <RefreshCw className="size-3" aria-hidden />
              {t('Reset URL (if it leaked)')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
