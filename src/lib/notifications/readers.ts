import { isValidTimeZone } from '@/lib/profiles/timezone'

interface AccountSettings {
  user_id: string
  time_zone: string | null
  device_time_zone: string | null
  locale: string | null
}

/**
 * L'heure et la langue de chacun, pour ce qui part sans navigateur : rappels et résumé. L'heure
 * choisie dans les réglages, sinon celle de l'appareil. Sans elle, « demain » se comptait à
 * Séoul : à Paris, une sortie de 16 h le jour même était annoncée pour le lendemain.
 */
export function readersOf(settings: readonly AccountSettings[]) {
  const timeZones = new Map<string, string>()
  const locales = new Map<string, string>()
  for (const { user_id, time_zone, device_time_zone, locale } of settings) {
    const zone = [time_zone, device_time_zone].find(isValidTimeZone)
    if (zone) timeZones.set(user_id, zone)
    if (locale) locales.set(user_id, locale)
  }
  return { timeZones, locales }
}
