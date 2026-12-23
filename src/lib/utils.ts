import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { INTL_LOCALES, type Locale } from '@/lib/i18n/config'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** « 12400 » → « 12.4K », « 12,4 k » en français : compteurs compacts. */
export function compactNumber(n: number, locale: Locale): string {
  return new Intl.NumberFormat(INTL_LOCALES[locale], {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(n)
}
