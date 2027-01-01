'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { dateFormat } from '@/lib/i18n/formats'

/** L'heure là-bas, en janvier puis en juillet : l'heure d'été change tout entre Paris et Lagos. */
const clockIn = (timeZone: string) =>
  [0, 6].map((month) =>
    dateFormat('en', { timeZone, dateStyle: 'short', timeStyle: 'short' }).format(
      Date.UTC(new Date().getFullYear(), month, 15),
    ),
  )

/** Tokyo et Séoul sont à la même heure ; « Japan » est un autre nom de Tokyo. */
const isSameTime = (a: string, b: string) => clockIn(a).join() === clockIn(b).join()

/**
 * Note l'heure de l'appareil dans le cookie `tz`, que le serveur lit ensuite (`getDeviceTimeZone`).
 * `served` est celle qu'il a supposée : la page n'est redemandée que si elle était fausse.
 */
export function TimezoneCookie({ served }: { served: string }) {
  const router = useRouter()
  useEffect(() => {
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (!here) return
    const known = document.cookie
      .split('; ')
      .find((c) => c.startsWith('tz='))
      ?.slice(3)
    if (decodeURIComponent(known ?? '') === here) return
    document.cookie = `tz=${encodeURIComponent(here)}; Max-Age=31536000; Path=/; SameSite=Lax`
    if (!isSameTime(here, served)) router.refresh()
  }, [router, served])
  return null
}
