import { DEFAULT_LOCALE, isLocale, type Locale } from './config'
import { fr } from './fr'
import { ja } from './ja'
import { createTranslate, type Translate } from './translate'

const TRANSLATORS: Record<Locale, Translate> = {
  en: createTranslate('en', null),
  fr: createTranslate('fr', fr),
  ja: createTranslate('ja', ja),
}

/** Traducteur d'une langue connue d'avance (notifications, e-mails). */
export function translatorFor(locale: string | null | undefined): Translate {
  return TRANSLATORS[isLocale(locale) ? locale : DEFAULT_LOCALE]
}
