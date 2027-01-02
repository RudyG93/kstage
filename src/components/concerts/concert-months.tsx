'use client'

import { useId } from 'react'
import { ChevronDown } from 'lucide-react'
import { ConcertRows } from '@/components/concerts/concert-rows'
import { MineToggle } from '@/components/ui/mine-toggle'
import { Panel } from '@/components/ui/panel'
import { useKeptState } from '@/hooks/use-kept-state'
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
  const [wantsMine, setWantsMine] = useKeptState('mine', false)
  // Le choix reste quand on revient ; sans plus rien suivre, il laisserait une page vide, sans bouton.
  const isMine = wantsMine && mine.length > 0
  const followed = new Set(mine)
  const shown = isMine
    ? months
        .map(({ label, rows }) => ({
          label,
          rows: rows.filter(({ artists }) => artists.some(({ href }) => followed.has(href))),
        }))
        .filter(({ rows }) => rows.length > 0)
    : months
  const total = shown.reduce((sum, { rows }) => sum + rows.length, 0)
  return (
    <>
      {mine.length > 0 && <MineToggle isMine={isMine} onChange={setWantsMine} />}
      {shown.map((month, i) => (
        <Month
          key={`${month.label}-${isMine}`}
          name={`${month.label}-${isMine}`}
          month={month}
          startsOpen={total <= ALL_OPEN || i < OPEN_MONTHS}
        />
      ))}
    </>
  )
}

function Month({
  name,
  month,
  startsOpen,
}: {
  name: string
  month: ConcertMonth
  startsOpen: boolean
}) {
  const t = useT()
  const id = useId()
  const [isOpen, setIsOpen] = useKeptState(name, startsOpen)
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
