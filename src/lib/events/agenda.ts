import { eventDayKey, localDayKey } from './date'
import type { GroupedUpcomingEvent } from './grouping'

const WEEK_DAYS = 7
/** Une semaine creuse est complétée par la suite, pour ne pas laisser un trou. */
const MIN_EVENTS = 4
const MAX_EVENTS = 10
const DAY_MS = 86_400_000

export interface AgendaDay {
  /** Jour civil, « 2027-01-11 ». */
  key: string
  events: GroupedUpcomingEvent[]
}

export interface Agenda {
  week: AgendaDay[]
  later: AgendaDay[]
}

function byDay(events: readonly GroupedUpcomingEvent[], timeZone: string): AgendaDay[] {
  const days = new Map<string, GroupedUpcomingEvent[]>()
  for (const event of events) {
    const key = eventDayKey(event, timeZone)
    days.set(key, [...(days.get(key) ?? []), event])
  }
  return [...days].map(([key, dayEvents]) => ({ key, events: dayEvents }))
}

/** Les events des 7 prochains jours, puis la suite si la semaine est creuse. */
export function buildAgenda(
  events: readonly GroupedUpcomingEvent[],
  timeZone: string,
  nowIso: string = new Date().toISOString(),
): Agenda {
  const today = Date.parse(localDayKey(nowIso, timeZone))
  const isThisWeek = (e: GroupedUpcomingEvent) =>
    Date.parse(eventDayKey(e, timeZone)) < today + WEEK_DAYS * DAY_MS
  const sorted = events.toSorted((a, b) => a.start_at.localeCompare(b.start_at))
  const week = sorted.filter(isThisWeek).slice(0, MAX_EVENTS)
  const later = sorted.filter((e) => !isThisWeek(e)).slice(0, Math.max(0, MIN_EVENTS - week.length))
  return { week: byDay(week, timeZone), later: byDay(later, timeZone) }
}
