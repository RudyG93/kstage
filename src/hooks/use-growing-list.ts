'use client'

import { startTransition, useRef } from 'react'
import { useKeptState } from '@/hooks/use-kept-state'

/**
 * Une longue liste, dessinée au fil du défilement : `step` lignes, puis autant quand la
 * sentinelle posée à la fin approche. Tout reste atteignable, et l'écran ne porte pas 500 lignes
 * que personne ne regarde. En revenant sur la page, elle est aussi longue qu'on l'avait laissée.
 */
export function useGrowingList(
  name: string,
  {
    step,
    list = '',
    ahead = '600px',
  }: {
    step: number
    /** De quelle liste il s'agit (la recherche tapée, le mois) : une autre repart du début. */
    list?: string
    /** Tôt : arrivé au bout de la page, Chrome « suit » ce qui est dessous et saute. */
    ahead?: string
  },
) {
  const [grown, setGrown] = useKeptState(name, { list, count: step })
  const count = grown.list === list ? grown.count : step
  const observer = useRef<IntersectionObserver | null>(null)
  const sentinel = (node: Element | null) => {
    observer.current?.disconnect()
    observer.current = null
    if (!node) return
    observer.current = new IntersectionObserver(
      (entries) => {
        // Transition : ces lignes se préparent sans bloquer le défilement.
        if (entries.some((entry) => entry.isIntersecting))
          startTransition(() => setGrown({ list, count: count + step }))
      },
      { rootMargin: ahead },
    )
    observer.current.observe(node)
  }
  return { count, sentinel }
}
