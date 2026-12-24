'use client'

import type { Route } from 'next'
import { usePathname, useRouter } from 'next/navigation'
import { ArrowLeftIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

/** Les onglets du site : on n'en « revient » pas. */
const TABS = ['/', '/calendar', '/search', '/mvs', '/groups']

/** Où mène la flèche quand on est arrivé directement sur la page. */
const PARENTS: [prefix: string, parent: Route][] = [
  ['/groups/', '/groups'],
  ['/artists/', '/groups'],
  ['/mv/', '/mvs'],
  ['/show/', '/shows'],
  ['/concerts/', '/concerts'],
  ['/comebacks/', '/comebacks'],
  ['/admin/', '/admin'],
]

/** Y a-t-il une page du site derrière celle-ci ? */
function canGoBack(): boolean {
  const { navigation } = window as { navigation?: { canGoBack: boolean } }
  return navigation ? navigation.canGoBack : window.history.length > 1
}

/**
 * La flèche retour, au même endroit sur toutes les pages. Dans le header, elle
 * reste sous le pouce quel que soit le défilement.
 */
export function HeaderBack() {
  const t = useT()
  const router = useRouter()
  const pathname = usePathname()
  const isTab = TABS.includes(pathname)

  return (
    <button
      type="button"
      onClick={() => {
        if (canGoBack()) router.back()
        else router.push(PARENTS.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? '/')
      }}
      aria-label={t('Back')}
      className={cn(
        'hover:bg-hover focus-visible:ring-ring/50 -order-1 -ml-1 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors outline-none focus-visible:ring-2 md:order-none md:-mx-2',
        // Ordinateur : la place reste réservée, le menu ne bouge pas d'une page à l'autre.
        isTab && 'hidden md:invisible md:flex',
      )}
    >
      <ArrowLeftIcon className="size-5" aria-hidden />
    </button>
  )
}
