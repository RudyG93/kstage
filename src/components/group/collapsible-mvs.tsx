'use client'

import { useRef } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/button'
import { MvsGrid, type RatingMap } from './mvs-grid'
import { useKeptState } from '@/hooks/use-kept-state'
import type { MvEvent } from '@/lib/events/queries'
import { shownFirst } from '@/lib/utils'
import { useT } from '#i18n'

const FEW = 15

// Affiche les 15 derniers MV ; « Show all » déplie le reste, « Show less » le replie.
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
  const [expanded, setExpanded] = useKeptState('all clips', false)
  const button = useRef<HTMLButtonElement>(null)

  function toggle() {
    flushSync(() => setExpanded(!expanded))
    if (expanded) button.current?.scrollIntoView({ block: 'center' })
  }

  const first = shownFirst(mvs.length, FEW)
  const shown = expanded ? mvs : mvs.slice(0, first)

  return (
    <div className="space-y-3">
      <MvsGrid mvs={shown} ratings={ratings} timeZone={timeZone} />
      {mvs.length > first && (
        <Button ref={button} variant="outline" size="sm" aria-expanded={expanded} onClick={toggle}>
          {expanded ? t('Show less') : t('Show all {n}', { n: mvs.length })}
        </Button>
      )}
    </div>
  )
}
