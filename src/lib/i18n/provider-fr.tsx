'use client'

import type { ReactNode } from 'react'
import { TranslateProvider } from './client'
import { fr } from './fr'
import { createTranslate } from './translate'

const translate = createTranslate('fr', fr)

/** Chargé par `provider.tsx`, seulement pour les francophones. */
export function FrenchProvider({ children }: { children: ReactNode }) {
  return <TranslateProvider value={translate}>{children}</TranslateProvider>
}
