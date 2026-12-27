import { DEFAULT_LOCALE, isLocale, LOCALES, type Locale } from './config'
import { es } from './es'
import { fr } from './fr'
import { id } from './id'
import { ja } from './ja'
import { ko } from './ko'
import { pt } from './pt'
import { createTranslate, type Dictionary, type Translate } from './translate'

/** Pas de dictionnaire en anglais : c'est la langue des textes dans le code. */
export const DICTIONARIES: Record<Exclude<Locale, 'en'>, Dictionary> = { fr, es, pt, id, ko, ja }

const translators = new Map(
  LOCALES.map((locale) => [
    locale,
    createTranslate(locale, locale === 'en' ? null : DICTIONARIES[locale]),
  ]),
)

/** Traducteur d'une langue connue d'avance (notifications, e-mails). */
export function translatorFor(locale: string | null | undefined): Translate {
  return translators.get(isLocale(locale) ? locale : DEFAULT_LOCALE)!
}
