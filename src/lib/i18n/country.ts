import type { Locale } from './config'

function readCodes(): Map<string, string> {
  const english = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' })
  const letters = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i))
  return new Map(
    letters
      .flatMap((a) => letters.map((b) => a + b))
      // « FX » et « UK » sont d'anciens codes de la France et du Royaume-Uni.
      .filter((code) => new Intl.Locale(`und-${code}`).region === code)
      .flatMap((code) => {
        const name = english.of(code)
        return name ? [[name, code] as const] : []
      }),
  )
}
let codes: Map<string, string> | undefined
/** « Japan » → « JP », pour tous les pays connus d'`Intl`. Une liste fixe : on la lit une fois. */
export const codesByName = (): ReadonlyMap<string, string> => (codes ??= readCodes())

/** `Intl` dit « Hong Kong SAR China ». */
const SHORT_NAMES: Record<string, string> = { 'Hong Kong': 'HK', Macau: 'MO' }

/** « Japan » → « JP ». */
export const countryCode = (name: string): string | undefined =>
  SHORT_NAMES[name] ?? codesByName().get(name)

/** `Intl` donne ici le nom officiel (« 中華人民共和国香港特別行政区 ») : l'usage, plutôt. */
const EVERYDAY: Partial<Record<Locale, Record<string, string>>> = {
  fr: { Macau: 'Macao' },
  es: { Macau: 'Macao' },
  id: { Macau: 'Makau', 'United Kingdom': 'Inggris' },
  ko: { 'Hong Kong': '홍콩', Macau: '마카오', 'South Korea': '한국' },
  ja: { 'Hong Kong': '香港', Macau: 'マカオ', 'United States': 'アメリカ' },
}

/** Nom d'un pays dans la langue du site. Inconnu : le nom anglais de la source. */
export function countryName(name: string, locale: Locale): string {
  if (locale === 'en') return name
  const everyday = EVERYDAY[locale]?.[name]
  if (everyday) return everyday
  const code = codesByName().get(name)
  return (code && new Intl.DisplayNames(locale, { type: 'region' }).of(code)) || name
}
