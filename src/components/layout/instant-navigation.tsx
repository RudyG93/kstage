'use client'

import { useEffect, useState } from 'react'
import type { Route } from 'next'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useBrowsing } from './use-browsing'

/** En dessous, la souris ne fait que passer sur le lien. */
const HOVER_MS = 80

/**
 * Tous les groupes partagent le même code, tous les clips aussi : en charger UN
 * d'avance évite un aller-retour au premier que le visiteur ouvrira.
 */
const PAGE_KINDS = ['/groups/', '/mv/', '/artists/']
const readyKinds = new Set<string>()
/** On laisse d'abord la page en cours finir de se charger. */
const IDLE_MS = 1500

/** Page du site visée par l'événement, ou `null` si le navigateur doit s'en charger. */
function targetPage(event: Event): Route | null {
  const link = event.target instanceof Element ? event.target.closest('a') : null
  if (!link || link.target || link.origin !== window.location.origin) return null
  // Ces adresses AGISSENT quand on les ouvre (connexion Google, abonnement iCal).
  if (/^\/(api|auth)\//.test(link.pathname)) return null
  const page = link.pathname + link.search
  return page === window.location.pathname + window.location.search ? null : (page as Route)
}

/**
 * Rend les changements de page plus rapides, pour tous les liens du site :
 * - dès la deuxième page vue, une de chaque sorte se charge en arrière-plan (cf. `PAGE_KINDS`) ;
 * - à la souris, la page se charge dès le survol, donc avant le clic ;
 * - si elle tarde quand même, une barre en haut montre que le clic a été pris.
 *
 * Pas de chargement anticipé au doigt : faire défiler une liste commence par
 * toucher un lien, et chaque défilement chargerait une page pour rien.
 */
export function InstantNavigation() {
  const router = useRouter()
  const here = `${usePathname()}?${useSearchParams()}`
  const [page, setPage] = useState(here)
  const [leaving, setLeaving] = useState(false)
  const browsing = useBrowsing()

  // Page arrivée : on retire la barre pendant le rendu, sans passer par un effet.
  if (page !== here) {
    setPage(here)
    setLeaving(false)
  }

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined

    function onPointerOver(event: PointerEvent) {
      clearTimeout(timer)
      if (event.pointerType !== 'mouse') return
      const target = targetPage(event)
      if (target) timer = setTimeout(() => router.prefetch(target, { kind: 'full' }), HOVER_MS)
    }
    function onClick(event: MouseEvent) {
      const newTab = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
      if (event.button === 0 && !newTab && targetPage(event)) setLeaving(true)
    }

    document.addEventListener('pointerover', onPointerOver, { passive: true })
    document.addEventListener('click', onClick)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('pointerover', onPointerOver)
      document.removeEventListener('click', onClick)
    }
  }, [router])

  useEffect(() => {
    if (!browsing) return
    const timer = setTimeout(() => {
      for (const kind of PAGE_KINDS) {
        const link = document.querySelector<HTMLAnchorElement>(`main a[href^="${kind}"]`)
        if (!link || readyKinds.has(kind)) continue
        readyKinds.add(kind)
        router.prefetch(link.pathname as Route, { kind: 'full' })
      }
    }, IDLE_MS)
    return () => clearTimeout(timer)
  }, [browsing, page, router])

  return leaving ? <div className="nav-progress" aria-hidden /> : null
}
