'use client'

import { useEffect } from 'react'
import { setInstallOffer, type InstallEvent } from '@/lib/notifications/install'

/** Dans le layout : l'événement part avant qu'on ait ouvert les réglages. */
export function InstallListener() {
  useEffect(() => {
    const onOffer = (event: Event) => {
      event.preventDefault()
      setInstallOffer(event as InstallEvent)
    }
    const onInstalled = () => setInstallOffer(null)
    window.addEventListener('beforeinstallprompt', onOffer)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onOffer)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])
  return null
}
