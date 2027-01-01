'use client'

import { useEffect, useEffectEvent, useRef } from 'react'
import { sendProductEvent } from '@/lib/analytics/beacon'
import type { ProductEvent } from '@/lib/analytics/events'

/**
 * Une page vue, notée quand elle s'affiche vraiment : le serveur, lui, dessine aussi les pages
 * chargées d'avance, que personne n'ouvrira. Une seule fois par visite.
 */
export function TrackView({
  event,
  props,
}: {
  event: ProductEvent
  props?: Record<string, string>
}) {
  const sent = useRef(false)
  const send = useEffectEvent(() => sendProductEvent(event, props))
  useEffect(() => {
    // En développement, React rejoue chaque effet.
    if (sent.current) return
    sent.current = true
    send()
  }, [])
  return null
}
