import { cookies, headers } from 'next/headers'
import { cache, use } from 'react'
import { isLocale, LOCALE_COOKIE, matchLocale, type Locale } from './config'
import { translatorFor } from './dictionaries'

/** Langue du visiteur : son choix, sinon celle de son navigateur. */
export const getLocale = cache(async (): Promise<Locale> => {
  const chosen = (await cookies()).get(LOCALE_COOKIE)?.value
  return isLocale(chosen) ? chosen : matchLocale((await headers()).get('accept-language'))
})

/** Pour les composants `async`, les métadonnées et les Server Actions. */
export const getT = cache(async () => translatorFor(await getLocale()))

/** Côté serveur, `#i18n` mène ici : même appel que dans un composant client. */
export function useT() {
  return use(getT())
}
