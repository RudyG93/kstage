import { ConcertRows } from '@/components/concerts/concert-rows'
import { Expandable } from '@/components/ui/expandable'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { toConcertRows } from '@/lib/events/concert-rows'
import type { Concert } from '@/lib/events/concerts'
import { shownFirst } from '@/lib/utils'
import { useT } from '#i18n'

const FEW = 6

/** Bloc « Tour dates » d'une page groupe ou soliste. Rien si aucune date. */
export function TourDates({ concerts }: { concerts: readonly Concert[] }) {
  const t = useT()
  if (concerts.length === 0) return null
  const rows = toConcertRows(concerts, t.locale)
  const shown = shownFirst(rows.length, FEW)
  const rest = rows.slice(shown)

  return (
    <Panel id="tour-dates" className="scroll-mt-20">
      <PanelHeader
        label={t('Tour dates ({n})', { n: concerts.length })}
        action={{ label: t('All concerts'), href: '/concerts' }}
      />
      <ConcertRows rows={rows.slice(0, shown)} showGroup={false} />
      {rest.length > 0 && (
        <Expandable name="tour dates" more={t('Show {n} more', { n: rest.length })}>
          <ConcertRows rows={rest} showGroup={false} />
        </Expandable>
      )}
    </Panel>
  )
}
