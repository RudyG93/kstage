import { useSyncExternalStore } from 'react'

export interface InstallEvent extends Event {
  prompt: () => Promise<void>
}

/**
 * Chrome, Edge et Android proposent l'installation par un événement envoyé UNE
 * seule fois, sur la première page ouverte. On le garde pour que le bouton
 * marche encore quand on arrive dans les réglages.
 */
let offer: InstallEvent | null = null
const listeners = new Set<() => void>()

export function setInstallOffer(next: InstallEvent | null): void {
  offer = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useInstallOffer(): InstallEvent | null {
  return useSyncExternalStore(
    subscribe,
    () => offer,
    () => null,
  )
}
