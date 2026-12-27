/** Langues du site. L'anglais est la langue des textes dans le code. */
export const LOCALES = ['en', 'fr', 'es', 'pt', 'id', 'ko', 'ja'] as const
export type Locale = (typeof LOCALES)[number]

export const DEFAULT_LOCALE: Locale = 'en'
/** Choix fait dans le header. Absent : la langue du navigateur. */
export const LOCALE_COOKIE = 'locale'

/** Nom de chaque langue, écrit dans cette langue. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English',
  fr: 'Français',
  es: 'Español',
  pt: 'Português',
  id: 'Bahasa Indonesia',
  ko: '한국어',
  ja: '日本語',
}

/**
 * Réglage régional pour `Intl` : l'anglais du site est américain (« Dec 24 »,
 * « 6:00 PM »), l'espagnol celui d'Amérique latine, le portugais celui du Brésil.
 */
export const INTL_LOCALES: Record<Locale, string> = {
  en: 'en-US',
  fr: 'fr-FR',
  es: 'es-419',
  pt: 'pt-BR',
  id: 'id-ID',
  ko: 'ko-KR',
  ja: 'ja-JP',
}

export function isLocale(value: unknown): value is Locale {
  return LOCALES.includes(value as Locale)
}

/**
 * Première langue du site parmi celles du navigateur, dans l'ordre préféré :
 * `de,fr-CA;q=0.9,en;q=0.8` → `fr`.
 */
export function matchLocale(acceptLanguage: string | null | undefined): Locale {
  const wanted = (acceptLanguage ?? '')
    .split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().split(';')
      const q = params.find((p) => p.trim().startsWith('q='))
      return { lang: tag.split('-')[0].toLowerCase(), q: q ? Number(q.trim().slice(2)) : 1 }
    })
    .filter(({ q }) => q > 0)
    .sort((a, b) => b.q - a.q)
  return wanted.map(({ lang }) => lang).find(isLocale) ?? DEFAULT_LOCALE
}
