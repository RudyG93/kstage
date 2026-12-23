import { QueueRow } from '@/components/events/queue-row'
import { SectionTitle } from '@/components/home/section-title'
import type { Agenda, AgendaDay } from '@/lib/events/agenda'

const format = (key: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(new Date(key))

/** Un jour : sa date en grand à gauche, ce qui s'y passe à droite. */
function Day({ day, timeZone }: { day: AgendaDay; timeZone: string }) {
  return (
    <li className="flex gap-3 border-t py-2">
      <p className="w-12 shrink-0 pt-1.5 text-center">
        <span className="text-muted-foreground block text-[11px] font-medium">
          {format(day.key, { weekday: 'short' })}
        </span>
        <span className="font-heading tabular block text-[28px] leading-none font-extrabold tracking-[-0.04em]">
          {format(day.key, { day: 'numeric' })}
        </span>
        <span className="text-muted-foreground block text-[11px]">
          {format(day.key, { month: 'short' })}
        </span>
      </p>
      <div className="min-w-0 flex-1">
        {day.events.map((event) => (
          <QueueRow key={event.id} event={event} timeZone={timeZone} withDday={false} />
        ))}
      </div>
    </li>
  )
}

export function YourWeek({
  agenda,
  timeZone,
  isGlobal,
}: {
  agenda: Agenda
  timeZone: string
  /** Rien chez les groupes suivis : on montre tout le monde, et on le dit. */
  isGlobal: boolean
}) {
  const { week, later } = agenda
  return (
    <section>
      <SectionTitle
        title={isGlobal ? 'This week, all groups' : 'Your week'}
        action={{ label: 'Calendar', href: '/calendar' }}
      />
      {week.length === 0 && (
        <p className="text-muted-foreground border-t py-4 text-sm">
          Nothing in the next seven days.
        </p>
      )}
      <ul>
        {week.map((day) => (
          <Day key={day.key} day={day} timeZone={timeZone} />
        ))}
      </ul>
      {later.length > 0 && (
        <>
          <h3 className="text-muted-foreground pt-5 pb-2 text-sm font-semibold">After that</h3>
          <ul>
            {later.map((day) => (
              <Day key={day.key} day={day} timeZone={timeZone} />
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
