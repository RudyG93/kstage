import { ConcertRows } from '@/components/concerts/concert-rows'
import { Expandable } from '@/components/ui/expandable'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { toConcertRows } from '@/lib/events/concert-rows'
import type { Concert } from '@/lib/events/concerts'
import { shownFirst } from '@/lib/utils'
import { useT } from '#i18n'

const FEW = 6

/**
 * Bloc « Tour dates » d'une page groupe ou soliste. Rien si aucune date. Le nom de la tournée, une
 * fois s'il n'y en a qu'une : chez EXO, « Silent City » est celle d'EXO-KASE.
 */
export function TourDates({ concerts }: { concerts: readonly Concert[] }) {
  const t = useT()
  if (concerts.length === 0) return null
  const rows = toConcertRows(concerts, t.locale)
  const shown = shownFirst(rows.length, FEW)
  const rest = rows.slice(shown)
  const isMixed = new Set(rows.map(({ tour }) => tour)).size > 1

  return (
    <Panel id="tour-dates" className="scroll-mt-20">
      <PanelHeader
        label={t('Tour dates ({n})', { n: concerts.length })}
        action={{ label: t('All concerts'), href: '/concerts' }}
      />
      {!isMixed && (
        <p className="text-muted-foreground truncate border-b px-3 py-2 text-xs">{rows[0].tour}</p>
      )}
      <ConcertRows rows={rows.slice(0, shown)} showGroup={false} showTour={isMixed} />
      {rest.length > 0 && (
        <Expandable name="tour dates" more={t('Show {n} more', { n: rest.length })}>
          <ConcertRows rows={rest} showGroup={false} showTour={isMixed} />
        </Expandable>
      )}
    </Panel>
  )
}
