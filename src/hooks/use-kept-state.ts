'use client'

import { usePathname } from 'next/navigation'
import { useState } from 'react'

/** Tant que l'onglet est ouvert. Vide au chargement : le premier rendu est celui du serveur. */
const kept = new Map<string, unknown>()

/** L'étape de l'historique où l'on est. Un vieux navigateur n'en dit rien : la page suffit alors. */
const step = () =>
  (window as { navigation?: { currentEntry?: { key: string } } }).navigation?.currentEntry?.key

/**
 * Comme `useState`, mais retrouvé en revenant sur la page : recherche, filtres, liste déroulée.
 * Sans lui, le retour ramenait une liste courte, et le navigateur, qui cherchait l'ancienne
 * hauteur, descendait jusqu'en bas. Ouvrir la page de nouveau repart de zéro.
 */
export function useKeptState<T>(name: string, initial: T): [T, (next: T) => void] {
  const page = usePathname()
  const address = () => `${step()} ${page} ${name}`
  const [value, setValue] = useState<T>(() => {
    if (typeof window === 'undefined') return initial
    const found = kept.get(address())
    return found === undefined ? initial : (found as T)
  })
  const keep = (next: T) => {
    kept.set(address(), next)
    setValue(next)
  }
  return [value, keep]
}
