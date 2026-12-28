import type { Database } from '@/types/database'
import { kstDayKey } from './date'

type EventType = Database['public']['Enums']['event_type']

/**
 * Ce qui mérite l'affiche de l'accueil : une sortie. Un passage en music show
 * revient chaque semaine de promotion, il éclipserait le vrai comeback.
 */
const COMEBACK_TYPES = new Set<EventType>(['mv', 'release'])

export const isComeback = (event: { type: EventType }): boolean => COMEBACK_TYPES.has(event.type)

/** Le jour de ses débuts, un groupe ne fait pas un « comeback ». */
export const isDebut = (startAt: string, debutDate: string | null | undefined): boolean =>
  !!debutDate && kstDayKey(startAt) === debutDate
