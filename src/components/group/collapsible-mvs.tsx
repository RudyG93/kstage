'use client'

import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/button'
import { MvsGrid, type RatingMap } from './mvs-grid'
import type { MvEvent } from '@/lib/events/queries'
import { useT } from '#i18n'

const INITIAL = 15

// Affiche les 15 derniers MV ; « Show all » déplie le reste (§3.5), « Show less » le replie.
export function CollapsibleMvs({
  mvs,
  ratings,
  timeZone,
}: {
  mvs: MvEvent[]
  ratings?: RatingMap
  timeZone: string
}) {
  const t = useT()
  const [expanded, setExpanded] = useState(false)
  const button = useRef<HTMLButtonElement>(null)

  function toggle() {
    flushSync(() => setExpanded(!expanded))
    if (expanded) button.current?.scrollIntoView({ block: 'center' })
  }

  const shown = expanded ? mvs : mvs.slice(0, INITIAL)

  return (
    <div className="space-y-3">
      <MvsGrid mvs={shown} ratings={ratings} timeZone={timeZone} />
      {mvs.length > INITIAL && (
        <Button ref={button} variant="outline" size="sm" aria-expanded={expanded} onClick={toggle}>
          {expanded ? t('Show less') : t('Show all {n}', { n: mvs.length })}
        </Button>
      )}
    </div>
  )
}
