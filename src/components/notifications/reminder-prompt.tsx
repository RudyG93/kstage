'use client'

import Link from '@/components/ui/link'
import { useState, useSyncExternalStore, useTransition } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { iosNeedsInstall, pushSupported, subscribeToPush } from '@/lib/notifications/subscribe'
import { REMINDERS_LATER_COOKIE } from '@/lib/notifications/later-cookie'

type Status = 'idle' | 'on' | 'denied' | 'failed' | 'later'

const noop = () => () => {}

/** Ce que CE navigateur permet : l'iPhone exige l'installation, d'autres ne
 *  savent pas recevoir de notification du tout. */
function readSupport(): 'push' | 'ios' | 'none' {
  if (iosNeedsInstall()) return 'ios'
  return pushSupported() ? 'push' : 'none'
}

const TEXT: Record<'push' | 'ios' | 'none' | 'on' | 'denied' | 'failed', string> = {
  push: 'A notification the day before and on the day, on this device.',
  ios: 'On iPhone, add KStage to your Home Screen first: tap Share, then “Add to Home Screen”.',
  none: 'This browser can’t receive notifications. Put your groups in Google or Apple Calendar instead.',
  on: 'Done — we’ll ping you the day before and on the day.',
  denied:
    'Notifications are blocked for KStage. Allow them in your browser settings, then try again.',
  failed: 'That didn’t work. Please try again.',
}

/**
 * Proposition d'activer les rappels, sur l'accueil d'un compte qui n'en reçoit
 * aucun (c'est `ReminderSlot` qui en décide). « Not now » la range un mois.
 */
export function ReminderPrompt() {
  const support = useSyncExternalStore(noop, readSupport, () => 'push' as const)
  const [status, setStatus] = useState<Status>('idle')
  const [pending, startTransition] = useTransition()

  if (status === 'later') return null

  function turnOn() {
    startTransition(async () => {
      try {
        const result = await subscribeToPush('home')
        setStatus(result === 'subscribed' ? 'on' : 'denied')
      } catch (err) {
        console.error('[push] subscribe failed', err)
        setStatus('failed')
      }
    })
  }

  function later() {
    document.cookie = `${REMINDERS_LATER_COOKIE}=1; Max-Age=${30 * 24 * 60 * 60}; Path=/; SameSite=Lax`
    setStatus('later')
  }

  return (
    <section className="border-primary/30 bg-primary/5 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border p-3.5">
      <div className="min-w-0 flex-1 basis-56 space-y-0.5">
        <h2 className="text-sm font-semibold">
          {status === 'on' ? 'Reminders are on' : 'Get a reminder before each drop'}
        </h2>
        <p role="status" className="text-muted-foreground text-xs leading-relaxed text-pretty">
          {TEXT[status === 'idle' ? support : status]}
        </p>
      </div>
      {status !== 'on' && (
        <div className="flex items-center gap-1">
          {support === 'push' && (
            <Button type="button" size="sm" onClick={turnOn} disabled={pending}>
              {pending ? 'Turning on…' : 'Turn on'}
            </Button>
          )}
          {support === 'none' && (
            <Link href="/account#notifications" className={buttonVariants({ size: 'sm' })}>
              Set it up
            </Link>
          )}
          <Button type="button" variant="ghost" size="sm" onClick={later} disabled={pending}>
            Not now
          </Button>
        </div>
      )}
    </section>
  )
}
