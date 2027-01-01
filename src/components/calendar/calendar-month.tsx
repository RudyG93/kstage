'use client'

import type { ReactNode } from 'react'
import type { Route } from 'next'
import Link from '@/components/ui/link'
import { Cake, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { showInCalendar } from '@/components/calendar/use-calendar-view'
import { groupEventsByEventDay, localDayKey, monthYear, shortDate } from '@/lib/events/date'
import { clusterByGroup } from '@/lib/events/grouping'
import { eventHref } from '@/lib/events/href'
import { EVENT_TYPE_COLORS } from '@/lib/events/labels'
import { monthAfter, monthKey, type YearMonth } from '@/lib/events/month'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/panel'
import { Skeleton } from '@/components/ui/skeleton'
import { useGrowingList } from '@/hooks/use-growing-list'
import { QueueRow } from '@/components/events/queue-row'
import type { UpcomingEvent } from '@/lib/events/queries'
import { useT } from '#i18n'
import { INTL_LOCALES, type Locale } from '@/lib/i18n/config'
import { dateFormat } from '@/lib/i18n/formats'

/** De lundi à dimanche : le 2 janvier 2023 était un lundi. */
const weekdays = (locale: Locale) =>
  Array.from({ length: 7 }, (_, i) =>
    dateFormat(INTL_LOCALES[locale], { weekday: 'short', timeZone: 'UTC' }).format(
      Date.UTC(2023, 0, 2 + i),
    ),
  )

// Ordre canonique des dots (un par type d'event présent ce jour-là).
type DotType = keyof typeof EVENT_TYPE_COLORS
const TYPE_ORDER = Object.keys(EVENT_TYPE_COLORS) as DotType[]
const MAX_DOTS = 3

/** Rang dans l'agenda du jour. MV et sortie à égalité : le tri est stable, ceux
 * d'un même groupe restent donc côte à côte (`clusterByGroup`). */
const agendaRank = (type: DotType) =>
  type === 'mv' || type === 'release' ? 0 : type === 'music_show' ? 1 : 2

/**
 * Un jour de l'agenda : les sorties, puis les shows et les concerts. Les
 * anniversaires suivent sur une ligne : ils sont là presque chaque jour, à
 * plusieurs, et repoussaient la seule sortie du jour en bas de liste.
 */
function DayPanel({ events, timeZone }: { events: readonly UpcomingEvent[]; timeZone: string }) {
  const t = useT()
  const birthdays = events.filter((e) => e.type === 'anniversary')
  const rows = events
    .filter((e) => e.type !== 'anniversary')
    .sort((a, b) => agendaRank(a.type) - agendaRank(b.type))
  return (
    <Panel>
      <div className="divide-y">
        {rows.map((event) => (
          <QueueRow
            key={event.id}
            event={event}
            timeZone={timeZone}
            withCountdown
            lineupDisplay="full"
          />
        ))}
        {birthdays.length > 0 && (
          <div className="flex items-start gap-2.5 px-3 py-2.5">
            <Cake className="text-amber mt-1 size-4 shrink-0" aria-label={t('Birthdays')} />
            <ul className="flex flex-wrap gap-x-4">
              {birthdays.map((b) => (
                <li key={b.id}>
                  <Link
                    href={eventHref(b) as Route}
                    className="text-muted-foreground hover:text-foreground inline-flex min-h-6 items-center text-xs transition-colors"
                  >
                    <span className="text-foreground font-medium">{b.title}</span>
                    {b.groups?.name && !b.title.startsWith(b.groups.name) && (
                      <span>&nbsp;· {b.groups.name}</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Panel>
  )
}

/** Un concert de trois soirs a trois cases dans la grille, et une seule ligne dans la liste. */
function onceEach(days: readonly { key: string; dayEvents: UpcomingEvent[] }[]) {
  const listed = new Set<string>()
  return days.flatMap(({ key, dayEvents }) => {
    const rest = dayEvents.filter(({ id }) => !listed.has(id))
    for (const { id } of rest) listed.add(id)
    return rest.length > 0 ? [{ key, dayEvents: rest }] : []
  })
}

const openMonth = (month: YearMonth) => showInCalendar({ month: monthKey(month), day: null })

/** Le titre, et de quoi changer de mois. */
function MonthHeader({
  month,
  thisMonth,
  isLoading,
}: {
  month: YearMonth
  /** « 2027-01 », à l'heure du visiteur. */
  thisMonth: string
  isLoading: boolean
}) {
  const t = useT()
  const arrow = (by: 1 | -1, label: string, icon: ReactNode) => (
    <button
      type="button"
      onClick={() => openMonth(monthAfter(month, by))}
      aria-label={label}
      className="hover:bg-hover focus-visible:ring-ring/50 inline-flex size-7 items-center justify-center rounded-sm outline-none focus-visible:ring-2"
    >
      {icon}
    </button>
  )
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="font-heading text-[17px] font-extrabold tracking-[-0.01em]">
        {t('Calendar')}
      </h1>
      <div className="ml-auto flex items-center gap-2">
        {monthKey(month) !== thisMonth && (
          <button
            type="button"
            onClick={() => showInCalendar({ month: thisMonth, day: null })}
            className="label-data-inline text-muted-foreground hover:text-foreground min-h-7 rounded-sm px-1.5 text-xs transition-colors"
          >
            {t('Today')}
          </button>
        )}
        {/* Groupe nommé : les trois contrôles forment un pager, et le libellé
            de mois est le seul « MOIS AAAA » identifiable de la page (les
            rails en affichent d'autres). */}
        <div
          role="group"
          aria-label={t('Month navigation')}
          className="bg-secondary flex items-center gap-0.5 rounded-md border p-0.5"
        >
          {arrow(-1, t('Previous month'), <ChevronLeftIcon className="size-[13px]" />)}
          <span
            aria-live="polite"
            className={cn('tabular px-1.5 text-xs font-semibold', isLoading && 'opacity-60')}
          >
            {monthYear(`${monthKey(month)}-01`, t.locale)}
          </span>
          {arrow(1, t('Next month'), <ChevronRightIcon className="size-[13px]" />)}
        </div>
      </div>
    </div>
  )
}

/** La grille : un jour par case, et un point par sorte d'événement. */
function MonthGrid({
  month: { year, month },
  byDay,
  todayKey,
  selectedKey,
}: {
  month: YearMonth
  byDay: ReadonlyMap<string, UpcomingEvent[]>
  todayKey: string
  selectedKey: string | null
}) {
  const t = useT()
  const firstWeekday = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const prevMonthDays = new Date(Date.UTC(year, month - 1, 0)).getUTCDate()
  // Jours hors-mois affichés en faint (mockup) : fin du mois précédent +
  // début du suivant pour compléter la dernière semaine.
  const trailing = (7 - ((firstWeekday + daysInMonth) % 7)) % 7
  const cells: { day: number; inMonth: boolean }[] = [
    ...Array.from({ length: firstWeekday }, (_, i) => ({
      day: prevMonthDays - firstWeekday + 1 + i,
      inMonth: false,
    })),
    ...Array.from({ length: daysInMonth }, (_, i) => ({ day: i + 1, inMonth: true })),
    ...Array.from({ length: trailing }, (_, i) => ({ day: i + 1, inMonth: false })),
  ]

  return (
    <Panel>
      <div className="grid grid-cols-7 gap-1 p-2.5">
        {weekdays(t.locale).map((w) => (
          <div key={w} className="label-data-inline text-faint py-1 text-center text-[11px]">
            {w}
          </div>
        ))}
        {cells.map(({ day, inMonth }, i) => {
          if (!inMonth) {
            return (
              <div
                key={`out-${i}`}
                className="tabular text-faint flex h-11 items-start justify-center pt-1.5 text-[11px]"
                aria-hidden
              >
                {day}
              </div>
            )
          }
          const key = `${monthKey({ year, month })}-${String(day).padStart(2, '0')}`
          const dayEvents = byDay.get(key) ?? []
          const dayTypes = TYPE_ORDER.filter((type) => dayEvents.some((e) => e.type === type))
          const shownTypes = dayTypes.slice(0, MAX_DOTS)
          const isSelected = selectedKey === key
          const isToday = todayKey === key
          // Ring réservé aux jours de comeback (mv/release), pas à tout event.
          const hasComeback = dayEvents.some((e) => e.type === 'mv' || e.type === 'release')
          return (
            <button
              key={key}
              type="button"
              onClick={() => showInCalendar({ day: isSelected ? null : key })}
              aria-pressed={isSelected}
              aria-label={`${shortDate(`${key}T00:00:00Z`, t.locale, 'UTC')}, ${t.count(dayEvents.length, '{n} event', '{n} events')}`}
              className={cn(
                'focus-visible:ring-ring/50 flex h-11 flex-col items-center rounded-[7px] pt-1.5 outline-none focus-visible:ring-2',
                isToday
                  ? 'bg-primary/12 border-primary/60 border'
                  : 'bg-secondary hover:bg-hover border border-transparent',
                isSelected && 'ring-primary/60 ring-2',
                hasComeback && !isToday && !isSelected && 'ring-primary/35 ring-1 ring-inset',
              )}
            >
              <span
                className={cn(
                  'tabular text-[11px] leading-none font-semibold',
                  isToday && 'text-primary',
                )}
              >
                {day}
              </span>
              <span className="mt-1 flex h-[4px] items-center gap-[2px]" aria-hidden>
                {shownTypes.map((type) => (
                  <span
                    key={type}
                    className="size-[4px] rounded-full"
                    style={{ backgroundColor: EVENT_TYPE_COLORS[type] }}
                  />
                ))}
              </span>
            </button>
          )
        })}
      </div>
    </Panel>
  )
}

/** À la place des jours : rien ce mois-ci, ou un mois qui n'arrive pas. */
function InsteadOfDays({ text, action }: { text: string; action?: [string, () => void] }) {
  return (
    <div className="text-muted-foreground space-y-3 rounded-lg border border-dashed px-6 py-12 text-center text-sm">
      <p>{text}</p>
      {action && (
        <Button variant="secondary" size="sm" onClick={action[1]}>
          {action[0]}
        </Button>
      )}
    </div>
  )
}

/** Le mois : sa grille, puis ses jours en listes denses. */
export function CalendarMonth({
  month,
  day,
  events,
  timeZone,
  status = 'ready',
  onRetry,
  onShowAll,
}: {
  month: YearMonth
  /** « 2027-03-12 » : le seul jour à lister. */
  day?: string | null
  events: UpcomingEvent[]
  timeZone: string
  status?: 'ready' | 'loading' | 'failed'
  onRetry?: () => void
  /** Quand des filtres cachent une partie du mois. */
  onShowAll?: () => void
}) {
  const t = useT()
  // Chronologie + clustering par groupe : deux events du même groupe le
  // même jour se suivent dans la liste.
  const byDay = new Map(
    [...groupEventsByEventDay(events, timeZone)].map(([k, v]) => [k, clusterByGroup(v)]),
  )
  const todayKey = localDayKey(new Date().toISOString(), timeZone)
  const selectedKey = day?.startsWith(monthKey(month)) ? day : null
  // Un mois fait quinze écrans de téléphone : la suite se dessine en descendant.
  const { count, sentinel } = useGrowingList('days', {
    step: 8,
    list: monthKey(month),
    ahead: '1500px',
  })

  // Listes par jour : le jour sélectionné seul, sinon tous les jours à venir du
  // mois (aujourd'hui inclus) — ou tout le mois s'il est déjà passé.
  const dayKeys = [...byDay.keys()].filter((k) => k.startsWith(monthKey(month))).sort()
  const upcomingKeys = dayKeys.filter((k) => k >= todayKey)
  const eventsOn = (key: string) => ({ key, dayEvents: byDay.get(key) ?? [] })
  const listedDays = selectedKey
    ? [eventsOn(selectedKey)]
    : onceEach((upcomingKeys.length > 0 ? upcomingKeys : dayKeys).map(eventsOn))

  const dayTitle = (key: string) => {
    const label = dateFormat(INTL_LOCALES[t.locale], {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${key}T00:00:00Z`))
    return key === todayKey ? t('Today, {date}', { date: label }) : label
  }

  return (
    <div className="space-y-3" aria-busy={status === 'loading'}>
      <MonthHeader
        month={month}
        thisMonth={todayKey.slice(0, 7)}
        isLoading={status === 'loading'}
      />
      <MonthGrid month={month} byDay={byDay} todayKey={todayKey} selectedKey={selectedKey} />

      {status === 'loading' ? (
        <div className="space-y-2 pt-1">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg" />
          ))}
        </div>
      ) : status === 'failed' ? (
        <InsteadOfDays
          text={t('This month could not be loaded.')}
          action={onRetry && [t('Try again'), onRetry]}
        />
      ) : listedDays.length === 0 ? (
        <InsteadOfDays
          text={t(onShowAll ? 'Nothing this month with these filters.' : 'No events this month.')}
          action={onShowAll && [t('Show everything'), onShowAll]}
        />
      ) : (
        listedDays.slice(0, count).map(({ key, dayEvents }) => (
          <div key={key} className="space-y-1.5">
            <div className="flex items-baseline justify-between px-1">
              <span className="label-data">{dayTitle(key)}</span>
              <span className="label-data-inline text-faint tabular text-[11px]">
                {t.count(dayEvents.length, '{n} event', '{n} events')}
              </span>
            </div>
            {dayEvents.length > 0 ? (
              <DayPanel events={dayEvents} timeZone={timeZone} />
            ) : (
              <div className="text-muted-foreground rounded-lg border border-dashed px-6 py-8 text-center text-sm">
                {t('No events this day.')}
              </div>
            )}
          </div>
        ))
      )}
      {status === 'ready' && listedDays.length > count && (
        <div ref={sentinel} className="h-px" aria-hidden />
      )}
    </div>
  )
}
