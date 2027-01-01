import { LOCALES } from '@/lib/i18n/config'
import { countryNames } from '@/lib/i18n/formats'
import { codesByName, countryName } from '@/lib/i18n/country'
import { normalize } from '@/lib/scrapers/group-match'

/** Nos concerts disent « Hong Kong » ; la liste d'`Intl`, « Hong Kong SAR China ». */
const AS_WE_WRITE = ['Hong Kong', 'Macau', 'South Korea', 'United States', 'United Kingdom']
/** Ce que les gens écrivent, et qu'aucune liste ne donne. */
const SAID: Record<string, string> = {
  Korea: 'South Korea',
  Corée: 'South Korea',
  Corea: 'South Korea',
  Coreia: 'South Korea',
  USA: 'United States',
  America: 'United States',
  Amérique: 'United States',
  UK: 'United Kingdom',
  England: 'United Kingdom',
  Angleterre: 'United Kingdom',
}

function readNames(): Map<string, string> {
  const names = new Map<string, string>()
  for (const locale of LOCALES) {
    const own = countryNames(locale)
    for (const [english, code] of codesByName()) {
      names.set(normalize(own.of(code) ?? english), english)
    }
    for (const english of AS_WE_WRITE) names.set(normalize(countryName(english, locale)), english)
  }
  for (const [said, english] of Object.entries(SAID)) names.set(normalize(said), english)
  return names
}
let names: Map<string, string> | undefined

/** « japon », « 일본 », « USA » → « Japan », « Japan », « United States » : le nom de nos concerts. */
export const countryCalled = (text: string): string | undefined =>
  (names ??= readNames()).get(normalize(text))
