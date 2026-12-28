import { QueueRow } from '@/components/events/queue-row'
import { Panel, PanelHeader } from '@/components/ui/panel'
import type { GroupedUpcomingEvent } from '@/lib/events/grouping'
import { useT } from '#i18n'

const SHOWN = 8

/**
 * « À venir », sur la page d'un groupe ou d'un soliste. La liste est complète, le
 * comeback à l'affiche compris : en l'enlevant, la page écrivait « Rien de prévu »
 * sous « J-14 ». Même chose au-dessus de dates de tournée : pas de cadre vide.
 */
export function UpcomingPanel({
  events,
  hasConcerts,
  groupSlug,
  timeZone,
}: {
  events: readonly GroupedUpcomingEvent[]
  /** Ses concerts suivent, dans leur propre cadre. */
  hasConcerts: boolean
  groupSlug: string
  timeZone: string
}) {
  const t = useT()
  if (events.length === 0 && hasConcerts) return null
  return (
    <Panel>
      <PanelHeader
        label={t('Upcoming')}
        action={{ label: t('Calendar'), href: `/calendar?group=${groupSlug}` }}
      />
      {events.length === 0 ? (
        <p className="text-muted-foreground px-3 py-6 text-center text-sm">
          {t('Nothing scheduled yet.')}
        </p>
      ) : (
        <div className="divide-y">
          {events.slice(0, SHOWN).map((event) => (
            <QueueRow key={event.id} event={event} timeZone={timeZone} />
          ))}
        </div>
      )}
    </Panel>
  )
}
