import { cache } from 'react'
import type { Locale } from './config'

/** « Japan » → « JP », pour tous les pays connus d'`Intl`. */
const codesByName = cache(() => {
  const english = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' })
  const letters = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i))
  const codes = letters.flatMap((a) => letters.map((b) => a + b))
  return new Map(codes.map((code) => [english.of(code), code]))
})

/** Nom d'un pays dans la langue du site. Inconnu : le nom anglais de la source. */
export function countryName(name: string, locale: Locale): string {
  if (locale === 'en') return name
  const code = codesByName().get(name)
  return (code && new Intl.DisplayNames(locale, { type: 'region' }).of(code)) || name
}
