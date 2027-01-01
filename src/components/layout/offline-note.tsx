'use client'

import { useEffect, useRef, useSyncExternalStore } from 'react'
import { WifiOff } from 'lucide-react'
import { INTL_LOCALES } from '@/lib/i18n/config'
import { dateFormat } from '@/lib/i18n/formats'
import { useT } from '#i18n'

function subscribe(listener: () => void) {
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  return () => {
    window.removeEventListener('online', listener)
    window.removeEventListener('offline', listener)
  }
}
const neverChanges = () => () => {}

/** Sans réseau, ce qu'on lit date : on le dit, et de quand. */
export function OfflineNote() {
  const t = useT()
  const isOffline = useSyncExternalStore(
    subscribe,
    () => !navigator.onLine,
    () => false,
  )
  // Posé par `sw.js` sur la page qu'il avait gardée.
  const savedAt = useSyncExternalStore(
    neverChanges,
    () => document.documentElement.dataset.savedAt,
    () => undefined,
  )

  // Le réseau revient, et pas le temps d'une station : la page se met à jour.
  const wasOffline = useRef(false)
  useEffect(() => {
    if (isOffline) wasOffline.current = true
    if (isOffline || !savedAt || !wasOffline.current) return
    const timer = setTimeout(() => window.location.reload(), 2000)
    return () => clearTimeout(timer)
  }, [isOffline, savedAt])

  if (!isOffline && !savedAt) return null
  const when =
    savedAt &&
    dateFormat(INTL_LOCALES[t.locale], {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(Number(savedAt))
  return (
    <div
      role="status"
      className="bg-secondary flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 border-b px-3 py-2 text-center text-xs"
    >
      <WifiOff className="text-amber size-4 shrink-0" aria-hidden />
      <span>
        {when
          ? t('No connection, so this is the page from {when}.', { when })
          : t('No connection. What you see may be out of date.')}
      </span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="min-h-7 font-semibold underline underline-offset-4"
      >
        {t('Try again')}
      </button>
    </div>
  )
}
