import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { INTL_LOCALES, type Locale } from '@/lib/i18n/config'
import { numberFormat } from '@/lib/i18n/formats'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Lignes montrées d'emblée. Un bouton pour une ou deux de plus ne fait gagner de place à personne. */
export const shownFirst = (total: number, few: number) => (total <= few + 2 ? total : few)

/** « 12400 » → « 12.4K », « 12,4 k » en français : compteurs compacts. */
export function compactNumber(n: number, locale: Locale): string {
  return numberFormat(INTL_LOCALES[locale], {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(n)
}
