import type { Locale } from './config'

const ENGLISH = { one: 'st', two: 'nd', few: 'rd', other: 'th' } as const
const englishRules = new Intl.PluralRules('en', { type: 'ordinal' })

/** « 1st », « 12th » ; « 1re », « 12e » (une victoire : féminin) ; « 1.ª » ; « 12回目 ». */
export function ordinal(n: number, locale: Locale): string {
  switch (locale) {
    case 'en':
      return `${n}${ENGLISH[englishRules.select(n) as keyof typeof ENGLISH]}`
    case 'fr':
      return n === 1 ? '1re' : `${n}e`
    case 'es':
      return `${n}.ª`
    case 'pt':
      return `${n}ª`
    case 'id':
      return `ke-${n}`
    case 'ko':
      return `${n}번째`
    case 'ja':
      return `${n}回目`
  }
}
