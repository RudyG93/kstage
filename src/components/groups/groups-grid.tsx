'use client'

import { startTransition, useEffect, useRef, useState } from 'react'
import type { Route } from 'next'
import { GroupCard, type GroupCardData, type NextEventInfo } from '@/components/groups/group-card'
import type { ActivityStatus } from '@/lib/groups/activity'
import { cn } from '@/lib/utils'

export type GroupGridItem = {
  group: GroupCardData
  href?: Route
  nextEvent?: NextEventInfo | null
  activity?: ActivityStatus
}

/**
 * Lot initial rendu (SSR + premier paint) ; la suite arrive au scroll. Chaque
 * tuile rendue charge sa photo aussitôt : les lots sont donc petits, et prêts
 * bien avant qu'on y arrive.
 */
const INITIAL_WINDOW = 24
const WINDOW_STEP = 24
/** Environ trois écrans d'avance. */
const AHEAD = '2400px'

/** Grille de groupes, rendue par lots : 264 tuiles d'un coup alourdissaient la page. */
export function GroupsGrid({
  items,
  timeZone,
  followedIds,
}: {
  items: GroupGridItem[]
  timeZone: string
  followedIds: ReadonlySet<string>
}) {
  const [visible, setVisible] = useState(INITIAL_WINDOW)
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const shown = items.slice(0, visible)
  const hasMore = shown.length < items.length

  useEffect(() => {
    const el = sentinelRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        // Transition : ces tuiles se préparent sans bloquer le défilement.
        if (entries.some((e) => e.isIntersecting))
          startTransition(() => setVisible((v) => v + WINDOW_STEP))
      },
      // Tôt : arrivé au bout de la page, Chrome « suit » ce qui est dessous et saute.
      { rootMargin: AHEAD },
    )
    observer.observe(el)
    return () => observer.disconnect()
    // `shown.length` : après chaque lot, on regarde s'il en faut déjà un autre.
  }, [hasMore, shown.length])

  return (
    <>
      <div className="grid grid-cols-2 gap-[9px] sm:grid-cols-3 xl:grid-cols-4">
        {shown.map((it, i) => (
          // `content-visibility` : le navigateur ne dessine pas les tuiles loin de
          // l'écran. `aspect-square` leur garde leur place.
          <div
            key={it.group.slug}
            className={cn('aspect-square', i >= 12 && '[content-visibility:auto]')}
          >
            <GroupCard
              group={it.group}
              isFollowing={followedIds.has(it.group.id)}
              timeZone={timeZone}
              href={it.href}
              nextEvent={it.nextEvent}
              activity={it.activity}
              eager
            />
          </div>
        ))}
      </div>
      {hasMore && <div ref={sentinelRef} className="h-px" aria-hidden />}
    </>
  )
}
