'use client'

import type { Route } from 'next'
import { GroupCard, type GroupCardData, type NextEventInfo } from '@/components/groups/group-card'
import { useGrowingList } from '@/hooks/use-growing-list'
import { cn } from '@/lib/utils'

export type GroupGridItem = {
  group: GroupCardData
  href?: Route
  nextEvent?: NextEventInfo | null
  activity?: string | null
}

/** Chaque tuile dessinée charge sa photo aussitôt : de petits lots, prêts bien avant qu'on y arrive. */
const STEP = 24
/** Environ trois écrans d'avance. */
const AHEAD = '2400px'

/** Grille de groupes, rendue par lots : 264 tuiles d'un coup alourdissaient la page. */
export function GroupsGrid({
  name,
  items,
  timeZone,
  followedIds,
}: {
  /** Une page a plusieurs grilles : chacune retrouve la sienne au retour. */
  name: string
  items: GroupGridItem[]
  timeZone: string
  followedIds: ReadonlySet<string>
}) {
  const { count, sentinel } = useGrowingList(`grid ${name}`, { step: STEP, ahead: AHEAD })
  const shown = items.slice(0, count)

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
      {shown.length < items.length && <div ref={sentinel} className="h-px" aria-hidden />}
    </>
  )
}
