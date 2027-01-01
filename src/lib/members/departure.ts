import { formatKst } from '@/lib/events/date'
import type { Translate } from '@/lib/i18n/translate'

/**
 * « Left the group in March 2026 » → « A quitté le groupe en mars 2026 ». La base le garde en
 * anglais, et la page l'affichait ainsi dans les sept langues. Une autre raison reste telle quelle.
 */
export function departure(reason: string | null, t: Translate): string | null {
  const [, month, year] = /^Left the group in (?:([A-Z][a-z]+) )?(\d{4})$/.exec(reason ?? '') ?? []
  if (!year) return reason
  const date = month
    ? formatKst(new Date(`${month} 15, ${year} UTC`).toISOString(), t.locale, {
        month: 'long',
        year: 'numeric',
      })
    : year
  return t('Left the group in {date}', { date })
}
