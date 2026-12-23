'use client'

import { createContext, useContext, type ReactNode } from 'react'
import { createTranslate, type Translate } from './translate'

const TranslateContext = createContext<Translate>(createTranslate('en', null))

/** Côté navigateur, `#i18n` mène ici. */
export function useT(): Translate {
  return useContext(TranslateContext)
}

export function TranslateProvider({ value, children }: { value: Translate; children: ReactNode }) {
  return <TranslateContext value={value}>{children}</TranslateContext>
}
