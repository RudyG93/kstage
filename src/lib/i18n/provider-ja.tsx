'use client'

import type { ReactNode } from 'react'
import { TranslateProvider } from './client'
import { ja } from './ja'
import { createTranslate } from './translate'

const translate = createTranslate('ja', ja)

/** Chargé par `provider.tsx`, seulement pour ceux qui lisent le site en japonais. */
export function JapaneseProvider({ children }: { children: ReactNode }) {
  return <TranslateProvider value={translate}>{children}</TranslateProvider>
}
