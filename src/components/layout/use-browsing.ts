import { useState, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import { isInstalled } from '@/lib/installed'

const neverChanges = () => () => {}

/**
 * Le visiteur parcourt-il le site ? Oui dès sa deuxième page, ou d'emblée dans l'appli installée.
 *
 * Charger les onglets d'avance fait calculer neuf pages au serveur au lieu d'une, et relire la base
 * autant de fois : pour rien, si l'on arrive de Google et que l'on repart (2027-01-02).
 */
export function useBrowsing(): boolean {
  const pathname = usePathname()
  const [first] = useState(pathname)
  const [hasMoved, setHasMoved] = useState(false)
  if (!hasMoved && pathname !== first) setHasMoved(true)
  const installed = useSyncExternalStore(neverChanges, isInstalled, () => false)
  return hasMoved || installed
}
