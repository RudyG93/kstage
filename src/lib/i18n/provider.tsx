'use client'

import dynamic from 'next/dynamic'
import type { ReactNode } from 'react'
import type { Locale } from './config'

// Les textes français pèsent 14 Ko : seuls les francophones les téléchargent.
const FrenchProvider = dynamic(() => import('./provider-fr').then((m) => m.FrenchProvider))

/** Donne les textes de la langue choisie à tout ce qui s'exécute dans le navigateur. */
export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return locale === 'fr' ? <FrenchProvider>{children}</FrenchProvider> : children
}
