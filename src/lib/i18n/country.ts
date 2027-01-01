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

/** Des villes ont changé de nom : un vieux navigateur donne encore l'ancien. */
const RENAMED: Record<string, string> = {
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
}
const currentZone = (timeZone: string) => RENAMED[timeZone] ?? timeZone

/** Une propriété jusqu'à Node 22, une fonction ensuite ; TypeScript ne connaît ni l'une ni l'autre. */
type Region = Intl.Locale & { timeZones?: string[]; getTimeZones?: () => string[] }

function readZones(): Map<string, string> {
  return new Map(
    [...codesByName().values()].flatMap((code) => {
      const region: Region = new Intl.Locale(`und-${code}`)
      const zones = region.getTimeZones?.() ?? region.timeZones ?? []
      return zones.map((zone) => [currentZone(zone), code] as const)
    }),
  )
}
let zones: Map<string, string> | undefined
/** « Asia/Tokyo » → « JP ». Un pays a plusieurs fuseaux, un fuseau n'a qu'un pays. */
const countryOfTimeZone = (timeZone: string): string | undefined =>
  (zones ??= readZones()).get(currentZone(timeZone))

/** « Japan », pour qui vit à l'heure de Tokyo. Heure ou pays inconnus : non. */
export function isInCountryOf(
  timeZone: string | undefined,
  country: string | null | undefined,
): boolean {
  const home = timeZone && countryOfTimeZone(timeZone)
  return Boolean(home && country && home === countryCode(country))
}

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
