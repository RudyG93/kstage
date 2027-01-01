'use client'

import { useEffect } from 'react'
import { isInstalled } from '@/lib/installed'

/**
 * Dans l'appli installée, l'accueil et le calendrier se lisent sans réseau. `sw.js` les garde, et
 * les refait quand ils datent ou quand le compte change.
 */
export function SavedPages({ viewer }: { viewer: string }) {
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !isInstalled()) return
    void navigator.serviceWorker
      .register('/sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then(({ active }) => active?.postMessage({ viewer }))
      // Un navigateur qui refuse : l'appli marche, mais seulement en ligne.
      .catch(() => {})
  }, [viewer])
  return null
}
