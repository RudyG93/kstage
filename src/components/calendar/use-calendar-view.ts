'use client'

import { useSearchParams } from 'next/navigation'
import { FILTERABLE_EVENT_TYPES } from '@/lib/events/labels'
import { parseMonthKey, type YearMonth } from '@/lib/events/month'

type View = 'month' | 'day' | 'type' | 'group'

/**
 * Ce que montre le calendrier — le mois, le jour choisi, les types — vit dans l'adresse. On ouvre
 * un concert de mars, on revient : c'est encore mars, encore les concerts. Gardé dans le
 * composant, tout repartait de zéro au retour.
 */
export function useCalendarView(pageMonth: YearMonth) {
  const params = useSearchParams()
  const wanted = params.get('type')?.split(',') ?? []
  return {
    month: parseMonthKey(params.get('month')) ?? pageMonth,
    day: params.get('day'),
    types: FILTERABLE_EVENT_TYPES.filter((type) => wanted.includes(type)),
    /** « Calendrier → », depuis la page d'un groupe. */
    groups: params.get('group')?.split(',').filter(Boolean) ?? [],
  }
}

/** Écrit l'adresse sans rien demander au serveur : Next fait suivre `useSearchParams`. */
export function showInCalendar(changes: Partial<Record<View, string | null>>) {
  const params = new URLSearchParams(window.location.search)
  for (const [name, value] of Object.entries(changes)) {
    if (value) params.set(name, value)
    else params.delete(name)
  }
  const query = params.toString()
  window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname)
}
