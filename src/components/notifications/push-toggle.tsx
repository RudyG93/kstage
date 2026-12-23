'use client'

import { useState, useTransition } from 'react'
import { BellIcon, BellOffIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { subscribeToPush, unsubscribeFromPush } from '@/lib/notifications/subscribe'
import { usePushState } from '@/lib/notifications/use-push-state'
import { useT } from '#i18n'

export function PushToggle() {
  const t = useT()
  // État réconcilié navigateur ↔ base : un abonnement navigateur sans ligne
  // en base ne reçoit rien, et le bouton affichait quand même « Disable ».
  const { supported, enabled, denied, setEnabled, setDenied } = usePushState()
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()

  if (supported === null) return null

  function onToggle() {
    startTransition(async () => {
      setFailed(false)
      try {
        if (enabled) {
          await unsubscribeFromPush()
          setEnabled(false)
          return
        }
        const result = await subscribeToPush('account')
        if (result === 'denied') {
          setDenied(true)
          return
        }
        if (result === 'subscribed') {
          setEnabled(true)
          setDenied(false)
        }
      } catch (err) {
        console.error('[push] subscribe failed', err)
        setFailed(true)
      }
    })
  }

  return (
    <div className="rounded-lg border p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-0.5">
          {/* « Push notifications », pas « Daily » : le système couvre digest
              quotidien + hebdo + alertes comeback — le copy sous-vendait le
              hook de rétention au moment de l'opt-in (audit 2026-07-10). */}
          <p className="text-sm font-medium">{t('Push notifications')}</p>
          <p className="text-muted-foreground text-sm">
            {t('Daily & weekly digests of your upcoming events, plus comeback alerts.')}
          </p>
        </div>
        {supported ? (
          <Button
            type="button"
            variant={enabled ? 'secondary' : 'default'}
            size="sm"
            onClick={onToggle}
            disabled={pending}
            aria-pressed={enabled}
          >
            {enabled ? <BellOffIcon aria-hidden /> : <BellIcon aria-hidden />}
            {enabled ? t('Disable') : t('Enable')}
          </Button>
        ) : (
          <span className="text-muted-foreground text-sm">{t('Not supported')}</span>
        )}
      </div>
      {/* role=alert : ces retours arrivent après une action async sans
          déplacement de focus — sans live region, un lecteur d'écran n'entend
          jamais l'échec (WCAG 4.1.3). */}
      {denied && !enabled && (
        <p role="alert" className="text-muted-foreground mt-3 text-xs">
          {t(
            'Notifications are blocked in your browser settings. Re-enable them for this site to turn on push reminders.',
          )}
        </p>
      )}
      {failed && (
        <p role="alert" className="text-destructive mt-3 text-xs">
          {t('Couldn’t update notifications. Please try again.')}
        </p>
      )}
    </div>
  )
}
