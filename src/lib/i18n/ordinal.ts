import type { Locale } from './config'

const ENGLISH = { one: 'st', two: 'nd', few: 'rd', other: 'th' } as const
const englishRules = new Intl.PluralRules('en', { type: 'ordinal' })

/** « 1st », « 12th » ; « 1re », « 12e » (une victoire : féminin) ; « 12回目 ». */
export function ordinal(n: number, locale: Locale): string {
  if (locale === 'fr') return n === 1 ? '1re' : `${n}e`
  if (locale === 'ja') return `${n}回目`
  return `${n}${ENGLISH[englishRules.select(n) as keyof typeof ENGLISH]}`
}
