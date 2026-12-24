'use client'

import { useSyncExternalStore } from 'react'
import { Download, ShareIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { setInstallOffer, useInstallOffer } from '@/lib/notifications/install'
import { iosNeedsInstall } from '@/lib/notifications/subscribe'
import { useT } from '#i18n'

const noop = () => () => {}

/**
 * Installer KStage comme une application, depuis les réglages.
 *
 * - **Chrome, Edge, Android** : un bouton ouvre la vraie fenêtre d'installation.
 * - **iPhone** : aucun bouton possible, on décrit le geste. L'installation y est
 *   obligatoire pour recevoir des notifications (iOS 16.4+).
 */
export function InstallPrompt() {
  const t = useT()
  const showIosHint = useSyncExternalStore(noop, iosNeedsInstall, () => false)
  const offer = useInstallOffer()

  if (offer) {
    return (
      <div className="bg-muted/50 flex items-center justify-between gap-3 rounded-lg border p-3">
        <p className="text-muted-foreground text-xs">
          {t('Install KStage for a full-screen calendar and instant launch.')}
        </p>
        <Button
          type="button"
          size="sm"
          onClick={() => {
            void offer.prompt()
            // Le geste est consommé : le navigateur ne le rejouera pas.
            setInstallOffer(null)
          }}
        >
          <Download aria-hidden />
          {t('Install')}
        </Button>
      </div>
    )
  }

  if (!showIosHint) return null

  return (
    <div className="bg-muted/50 text-muted-foreground flex items-start gap-2 rounded-lg border p-3 text-xs">
      <ShareIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        {t(
          'To get notifications on iPhone, add KStage to your Home Screen: tap the Share button, then “Add to Home Screen”.',
        )}
      </span>
    </div>
  )
}
