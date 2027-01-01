import { QueueRow } from '@/components/events/queue-row'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { foldEvents } from '@/lib/events/grouping'
import { getUpcomingEvents } from '@/lib/events/queries'
import { getT } from '@/lib/i18n/server'
import { getViewerTimeZone } from '@/lib/profiles/timezone'

const SHOWN = 5

/**
 * Ce que son groupe a de prévu, le plus proche d'abord. Concerts compris : en pleine
 * tournée, la page de Felix ne disait rien de Stray Kids.
 */
export async function GroupUpcoming({
  group,
}: {
  group: { id: string; slug: string; name: string }
}) {
  const groupIds = [group.id]
  const [t, timeZone, events, concerts] = await Promise.all([
    getT(),
    getViewerTimeZone(),
    getUpcomingEvents({ groupIds, limit: SHOWN }),
    getUpcomingEvents({ groupIds, types: ['concert'], limit: SHOWN }),
  ])
  const next = foldEvents(
    [...events, ...concerts].sort((a, b) => a.start_at.localeCompare(b.start_at)),
  ).slice(0, SHOWN)
  if (next.length === 0) return null

  return (
    <Panel>
      <PanelHeader
        label={t('Upcoming for {name}', { name: group.name })}
        action={{ label: t('Calendar'), href: `/calendar?group=${group.slug}` }}
      />
      <div className="divide-y">
        {next.map((event) => (
          <QueueRow key={event.id} event={event} timeZone={timeZone} />
        ))}
      </div>
    </Panel>
  )
}
