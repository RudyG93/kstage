import { ConcertRows } from '@/components/concerts/concert-rows'
import { Panel, PanelHeader } from '@/components/ui/panel'
import type { Concert } from '@/lib/events/concerts'
import { useT } from '#i18n'

const SHOWN = 6

/** Bloc « Tour dates » d'une page groupe ou soliste. Rien si aucune date. */
export function TourDates({ concerts }: { concerts: readonly Concert[] }) {
  const t = useT()
  if (concerts.length === 0) return null
  const rest = concerts.slice(SHOWN)

  return (
    <Panel id="tour-dates" className="scroll-mt-20">
      <PanelHeader
        label={t('Tour dates ({n})', { n: concerts.length })}
        action={{ label: t('All concerts'), href: '/concerts' }}
      />
      <ConcertRows concerts={concerts.slice(0, SHOWN)} showGroup={false} />
      {rest.length > 0 && (
        <details className="group border-t">
          <summary className="hover:bg-hover text-muted-foreground flex min-h-11 cursor-pointer items-center justify-center text-xs font-medium transition-colors group-open:hidden">
            {t('Show {n} more', { n: rest.length })}
          </summary>
          <ConcertRows concerts={rest} showGroup={false} />
        </details>
      )}
    </Panel>
  )
}
