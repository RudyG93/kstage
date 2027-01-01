'use client'

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from 'react'
import { CalendarMonth } from '@/components/calendar/calendar-month'
import { showInCalendar, useCalendarView } from '@/components/calendar/use-calendar-view'
import { useMonthEvents } from '@/components/calendar/use-month-events'
import { foldEvents, slugsOf, type GroupedUpcomingEvent } from '@/lib/events/grouping'
import type { YearMonth } from '@/lib/events/month'
import { isSyntheticSlot } from '@/lib/events/show-slots'

// Le mois entier arrive avec la page, et tout se filtre ici : cocher un groupe répond tout de
// suite. Quand le filtre était une navigation, chaque coche redemandait la page.

const STORAGE_KEY = 'kstage.filter.groups'
const neverChanges = () => () => {}

/** Un navigateur qui refuse tout stockage lève une erreur : le calendrier, lui, doit s'ouvrir. */
const storage = {
  read() {
    try {
      return window.localStorage.getItem(STORAGE_KEY)
    } catch {
      return null
    }
  },
  write(slugs: string | null) {
    try {
      if (slugs === null) window.localStorage.removeItem(STORAGE_KEY)
      else window.localStorage.setItem(STORAGE_KEY, slugs)
    } catch {}
  },
}

/**
 * Les groupes cochés : ceux de l'adresse (« Calendrier → » d'une page de groupe), sinon le
 * dernier choix, sinon les groupes suivis. `''` est un choix : tous les groupes.
 */
function useChosenGroups(fromAddress: string[], followedSlugs: string[]) {
  const stored = useSyncExternalStore(neverChanges, storage.read, () => null)
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const choice = picked === undefined ? stored : picked
  const onServer = new Set(fromAddress.length > 0 ? fromAddress : followedSlugs)
  const useOwn = fromAddress.length === 0 && choice !== null
  return {
    /** Ceux du HTML envoyé par le serveur, qui ne lit pas la mémoire du navigateur. */
    onServer,
    chosen: useOwn ? new Set(choice.split(',').filter(Boolean)) : onServer,
    choose(slugs: string | null) {
      storage.write(slugs)
      setPicked(slugs)
      if (fromAddress.length > 0) showInCalendar({ group: null })
    },
  }
}

function useCalendar({
  events: pageEvents,
  initialMonth,
  followedSlugs,
  allGroups,
  timeZone,
}: {
  /** Mois ENTIER non filtré (sorties, anniversaires, émissions habituelles). */
  events: GroupedUpcomingEvent[]
  /** Le mois de `events`. */
  initialMonth: YearMonth
  followedSlugs: string[]
  allGroups: { slug: string; name: string }[]
  /** Il décide des jours du mois, pas seulement de leur affichage. */
  timeZone: string
}) {
  const view = useCalendarView(initialMonth)
  const loaded = useMonthEvents(view.month, { month: initialMonth, events: pageEvents }, timeZone)
  const { onServer, chosen, choose } = useChosenGroups(view.groups, followedSlugs)

  const followed = new Set(followedSlugs)
  const shown = loaded.events.filter((e) => {
    if (view.types.length > 0 && !view.types.includes(e.type)) return false
    // « Tous les groupes » : les plus confidentiels, seulement si on les suit.
    if (chosen.size === 0) return !e.groups?.discreet || slugsOf(e).some((s) => followed.has(s))
    // Une émission sans programme n'est à personne.
    return !isSyntheticSlot(e) && slugsOf(e).some((slug) => chosen.has(slug))
  })

  return {
    allGroups,
    followedSlugs,
    /** Vide : tous les groupes. */
    selectedSlugs: chosen as ReadonlySet<string>,
    serverSlugs: onServer as ReadonlySet<string>,
    toggleSlug(slug: string) {
      const next = new Set(chosen)
      if (!next.delete(slug)) next.add(slug)
      choose([...next].join(','))
    },
    reset: () => choose(''),
    // Rien de mémorisé = « mes groupes », quels qu'ils soient ce jour-là. Écrire la liste la
    // figeait : un groupe suivi ensuite n'apparaissait jamais.
    selectMyGroups: () => choose(null),
    /** Vide : tous les types. */
    activeTypes: view.types as readonly string[],
    toggleType(type: string | null) {
      const active: readonly string[] = view.types
      const next =
        type && (active.includes(type) ? active.filter((t) => t !== type) : [...active, type])
      showInCalendar({ type: next ? next.join(',') : null })
    },
    isFiltered: view.types.length > 0 || chosen.size > 0,
    showAll() {
      choose('')
      showInCalendar({ type: null })
    },
    month: view.month,
    day: view.day,
    timeZone,
    events: foldEvents(shown),
    status: loaded.status,
    retry: loaded.retry,
  }
}

const Ctx = createContext<ReturnType<typeof useCalendar> | null>(null)

export function CalendarFilterProvider({
  children,
  ...page
}: Parameters<typeof useCalendar>[0] & { children: ReactNode }) {
  return <Ctx.Provider value={useCalendar(page)}>{children}</Ctx.Provider>
}

export function useCalendarFilters() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useCalendarFilters outside CalendarFilterProvider')
  return ctx
}

/** Le mois choisi, avec ce que les filtres laissent passer. */
export function CalendarEvents() {
  const calendar = useCalendarFilters()
  return (
    <CalendarMonth
      month={calendar.month}
      day={calendar.day}
      events={calendar.events}
      timeZone={calendar.timeZone}
      status={calendar.status}
      onRetry={calendar.retry}
      onShowAll={calendar.isFiltered ? calendar.showAll : undefined}
    />
  )
}
