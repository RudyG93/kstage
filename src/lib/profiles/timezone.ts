import { cache } from 'react'
import { cookies, headers } from 'next/headers'
import { userAgent } from 'next/server'
import { getViewer } from '@/lib/supabase/viewer'
import { dateFormat } from '@/lib/i18n/formats'

/** L'heure de référence, quand on ne sait rien du visiteur. */
const DEFAULT_TIME_ZONE = 'Asia/Seoul'

/** Valide un identifiant IANA (rejette une valeur cookie/DB corrompue). */
export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !tz) return false
  try {
    dateFormat('en', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

/**
 * L'heure de l'appareil : son cookie (posé par `TimezoneCookie`), sinon celle que Vercel déduit
 * de l'adresse du visiteur. Sans elle, la première page partait à l'heure de Séoul, puis se
 * redemandait tout entière. Un moteur de recherche, lui, n'habite nulle part.
 */
export const getDeviceTimeZone = cache(async (): Promise<string> => {
  const known = (await cookies()).get('tz')?.value
  if (isValidTimeZone(known)) return known
  const visitor = await headers()
  const guessed = visitor.get('x-vercel-ip-timezone')
  const isRobot = userAgent({ headers: visitor }).isBot
  return !isRobot && isValidTimeZone(guessed) ? guessed : DEFAULT_TIME_ZONE
})

/**
 * L'heure du visiteur, une fois par requête : celle de ses réglages, sinon celle de son appareil.
 * Le jour J, le calendrier et les heures écrites la suivent tous : un réglage « Paris » lu à Tokyo
 * donnait la date de Paris et l'heure de Tokyo, parfois un jour à côté (2027-01-02).
 */
export const getViewerTimeZone = cache(async (): Promise<string> => {
  const { profile } = await getViewer()
  const chosen = profile?.settings?.time_zone
  return isValidTimeZone(chosen) ? chosen : getDeviceTimeZone()
})
