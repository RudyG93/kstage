'use client'

import dynamic from 'next/dynamic'
import type { ReactNode } from 'react'
import type { Locale } from './config'

// Une quinzaine de Ko par langue : chacun ne télécharge que la sienne.
const FrenchProvider = dynamic(() => import('./provider-fr').then((m) => m.FrenchProvider))
const JapaneseProvider = dynamic(() => import('./provider-ja').then((m) => m.JapaneseProvider))

/** Donne les textes de la langue choisie à tout ce qui s'exécute dans le navigateur. */
export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  if (locale === 'fr') return <FrenchProvider>{children}</FrenchProvider>
  if (locale === 'ja') return <JapaneseProvider>{children}</JapaneseProvider>
  return children
}
