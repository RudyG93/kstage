import { QueueRow } from '@/components/events/queue-row'
import { SectionTitle } from '@/components/home/section-title'
import type { Agenda, AgendaDay } from '@/lib/events/agenda'
import { useT } from '#i18n'
import { INTL_LOCALES, type Locale } from '@/lib/i18n/config'
import { dateFormat } from '@/lib/i18n/formats'

const format = (key: string, locale: Locale, options: Intl.DateTimeFormatOptions) =>
  dateFormat(INTL_LOCALES[locale], { timeZone: 'UTC', ...options }).format(new Date(key))

/** Un jour : sa date en grand à gauche, ce qui s'y passe à droite. */
function Day({ day, timeZone }: { day: AgendaDay; timeZone: string }) {
  const { locale } = useT()
  return (
    <li className="flex gap-3 border-t py-2">
      <p className="w-12 shrink-0 pt-1.5 text-center">
        <span className="text-muted-foreground block text-[11px] font-medium">
          {format(day.key, locale, { weekday: 'short' })}
        </span>
        <span className="font-heading tabular block text-[28px] leading-none font-extrabold tracking-[-0.04em]">
          {Number(day.key.slice(8, 10))}
        </span>
        <span className="text-muted-foreground block text-[11px]">
          {format(day.key, locale, { month: 'short' })}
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
  const t = useT()
  const { week, later } = agenda
  return (
    <section>
      <SectionTitle
        title={isGlobal ? t('This week, all groups') : t('Your week')}
        action={{ label: t('Calendar'), href: '/calendar' }}
      />
      {week.length === 0 && (
        <p className="text-muted-foreground border-t py-4 text-sm">
          {t('Nothing in the next seven days.')}
        </p>
      )}
      <ul>
        {week.map((day) => (
          <Day key={day.key} day={day} timeZone={timeZone} />
        ))}
      </ul>
      {later.length > 0 && (
        <>
          <h3 className="text-muted-foreground pt-5 pb-2 text-sm font-semibold">
            {t('After that')}
          </h3>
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
