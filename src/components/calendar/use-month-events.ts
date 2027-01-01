'use client'

import { useEffect, useSyncExternalStore } from 'react'
import type { GroupedUpcomingEvent } from '@/lib/events/grouping'
import { monthAfter, monthKey, type YearMonth } from '@/lib/events/month'

type Month = { events: GroupedUpcomingEvent[]; at: number } | 'failed'

/** Au-delà, on redemande le mois, sans cesser de montrer celui qu'on a. */
const FRESH_MS = 5 * 60_000
/** La page finit d'abord de s'afficher. */
const NEIGHBOURS_AFTER_MS = 600
const NOTHING: GroupedUpcomingEvent[] = []

/** Hors du composant : en revenant d'une page, le mois est déjà là, et le défilement aussi. */
const months = new Map<string, Month>()
const asking = new Set<string>()
const readers = new Set<() => void>()

function subscribe(reader: () => void) {
  readers.add(reader)
  return () => readers.delete(reader)
}

function keep(address: string, month: Month | undefined) {
  if (month) months.set(address, month)
  else months.delete(address)
  for (const reader of readers) reader()
}

async function load(address: string) {
  const known = months.get(address)
  const isFresh = known && known !== 'failed' && Date.now() - known.at < FRESH_MS
  if (isFresh || asking.has(address)) return
  asking.add(address)
  if (known === 'failed') keep(address, undefined)
  try {
    const response = await fetch(address)
    if (!response.ok) throw new Error(`${response.status}`)
    const { events } = (await response.json()) as { events: GroupedUpcomingEvent[] }
    keep(address, { events, at: Date.now() })
  } catch {
    if (!known || known === 'failed') keep(address, 'failed')
  }
  asking.delete(address)
}

/**
 * Les événements d'un mois. Celui de la page est venu avec elle ; les autres se demandent, et les
 * deux voisins d'avance, pour que la flèche suivante réponde tout de suite.
 */
export function useMonthEvents(
  month: YearMonth,
  page: { month: YearMonth; events: GroupedUpcomingEvent[] },
  timeZone: string,
) {
  // Le fuseau décide des jours que le mois contient.
  const addressOf = (wanted: YearMonth) =>
    `/api/calendar/month?month=${monthKey(wanted)}&tz=${encodeURIComponent(timeZone)}`
  const own = addressOf(page.month)
  const address = addressOf(month)
  const before = addressOf(monthAfter(month, -1))
  const after = addressOf(monthAfter(month))
  const found = useSyncExternalStore(
    subscribe,
    () => months.get(address),
    () => undefined,
  )

  useEffect(() => {
    const ask = (wanted: string) => wanted !== own && void load(wanted)
    ask(address)
    const timer = setTimeout(() => [before, after].forEach(ask), NEIGHBOURS_AFTER_MS)
    return () => clearTimeout(timer)
  }, [own, address, before, after])

  const retry = () => void load(address)
  if (address === own) return { events: page.events, status: 'ready', retry } as const
  if (found === 'failed') return { events: NOTHING, status: 'failed', retry } as const
  if (!found) return { events: NOTHING, status: 'loading', retry } as const
  return { events: found.events, status: 'ready', retry } as const
}
