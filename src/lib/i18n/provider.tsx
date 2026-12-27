'use client'

import dynamic from 'next/dynamic'
import type { ReactNode } from 'react'
import { TranslateProvider } from './client'
import type { Locale } from './config'
import { createTranslate, type Dictionary } from './translate'

type Provider = (props: { children: ReactNode }) => ReactNode

function providerOf(locale: Locale, dictionary: Dictionary): Provider {
  const translate = createTranslate(locale, dictionary)
  return function DictionaryProvider({ children }) {
    return <TranslateProvider value={translate}>{children}</TranslateProvider>
  }
}

// Une quinzaine de Ko par langue : chacun ne télécharge que la sienne. Les chemins
// sont écrits en entier, c'est ce qui permet à Next de découper un fichier par langue.
const PROVIDERS: Record<Exclude<Locale, 'en'>, React.ComponentType<{ children: ReactNode }>> = {
  fr: dynamic(() => import('./fr').then((m) => providerOf('fr', m.fr))),
  es: dynamic(() => import('./es').then((m) => providerOf('es', m.es))),
  pt: dynamic(() => import('./pt').then((m) => providerOf('pt', m.pt))),
  id: dynamic(() => import('./id').then((m) => providerOf('id', m.id))),
  ko: dynamic(() => import('./ko').then((m) => providerOf('ko', m.ko))),
  ja: dynamic(() => import('./ja').then((m) => providerOf('ja', m.ja))),
}

/** Donne les textes de la langue choisie à tout ce qui s'exécute dans le navigateur. */
export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  if (locale === 'en') return children
  const Provider = PROVIDERS[locale]
  return <Provider>{children}</Provider>
}
