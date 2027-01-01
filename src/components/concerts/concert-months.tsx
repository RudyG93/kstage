'use client'

import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { ConcertRows } from '@/components/concerts/concert-rows'
import { Panel } from '@/components/ui/panel'
import type { ConcertMonth } from '@/lib/events/concert-rows'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

/** Jusque-là, tout est ouvert : rien à replier pour un pays ou pour mes groupes. */
const ALL_OPEN = 150
const OPEN_MONTHS = 2

/**
 * Les concerts, mois par mois. Dans le navigateur : le serveur n'envoie que les dates. Dessinées
 * d'avance, les 371 lignes pesaient 1,8 Mo, et chaque page du site les chargeait pour le menu.
 */
export function ConcertMonths({
  months,
  mine,
}: {
  months: readonly ConcertMonth[]
  /** Adresses des artistes suivis par le visiteur. */
  mine: readonly string[]
}) {
  const t = useT()
  const [isMine, setIsMine] = useState(false)
  const followed = new Set(mine)
  const shown = isMine
    ? months
        .map(({ label, rows }) => ({
          label,
          rows: rows.filter(({ artist }) => followed.has(artist.href)),
        }))
        .filter(({ rows }) => rows.length > 0)
    : months
  const total = shown.reduce((sum, { rows }) => sum + rows.length, 0)
  return (
    <>
      {mine.length > 0 && (
        <div className="flex gap-1.5" role="radiogroup" aria-label={t('Feed filter')}>
          <Choice isChosen={!isMine} onChoose={() => setIsMine(false)} label={t('All groups')} />
          <Choice isChosen={isMine} onChoose={() => setIsMine(true)} label={t('My groups')} />
        </div>
      )}
      {shown.map((month, i) => (
        <Month
          key={`${month.label}-${isMine}`}
          month={month}
          startsOpen={total <= ALL_OPEN || i < OPEN_MONTHS}
        />
      ))}
    </>
  )
}

function Choice({
  isChosen,
  onChoose,
  label,
}: {
  isChosen: boolean
  onChoose: () => void
  label: string
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={isChosen}
      onClick={onChoose}
      className={cn(
        'min-h-9 cursor-pointer rounded-md px-3 text-sm font-medium transition-colors',
        isChosen
          ? 'bg-foreground text-background'
          : 'bg-secondary text-muted-foreground hover:text-foreground',
      )}
    >
      {label}
    </button>
  )
}

function Month({ month, startsOpen }: { month: ConcertMonth; startsOpen: boolean }) {
  const t = useT()
  const id = useId()
  const [isOpen, setIsOpen] = useState(startsOpen)
  return (
    <section>
      <h2>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={id}
          onClick={() => setIsOpen(!isOpen)}
          className="focus-visible:ring-ring/50 flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md text-left text-base font-bold outline-none focus-visible:ring-2"
        >
          {month.label}
          <span className="tabular text-muted-foreground ml-auto text-xs font-normal">
            {t.count(month.rows.length, '{n} date', '{n} dates')}
          </span>
          <ChevronDown
            className={cn(
              'text-muted-foreground size-4 shrink-0 transition-transform',
              isOpen && 'rotate-180',
            )}
            aria-hidden
          />
        </button>
      </h2>
      <div id={id}>
        {isOpen && (
          <Panel>
            <ConcertRows rows={month.rows} />
          </Panel>
        )}
      </div>
    </section>
  )
}
