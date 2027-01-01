import { describe, expect, it } from 'vitest'
import { buildAgenda } from './agenda'
import type { GroupedUpcomingEvent } from './grouping'

const NOW = '2027-01-10T03:00:00Z' // 12 h à Tokyo
const event = (id: string, start_at: string, type = 'release', end_at: string | null = null) =>
  ({ id, start_at, end_at, type, status: 'confirmed' }) as unknown as GroupedUpcomingEvent

const ids = (days: { key: string; events: GroupedUpcomingEvent[] }[]) =>
  days.map((d) => `${d.key}:${d.events.map((e) => e.id).join('+')}`)

describe('buildAgenda', () => {
  it('range la semaine par jour civil du visiteur', () => {
    const { week, later } = buildAgenda(
      [
        event('b', '2027-01-11T09:00:00Z'),
        event('a', '2027-01-11T05:00:00Z'),
        event('nuit', '2027-01-12T16:00:00Z'), // déjà le 13 à Tokyo
        event('c', '2027-01-14T09:00:00Z'),
        event('d', '2027-01-20T09:00:00Z'),
      ],
      'Asia/Tokyo',
      NOW,
    )
    expect(ids(week)).toEqual(['2027-01-11:a+b', '2027-01-13:nuit', '2027-01-14:c'])
    expect(later).toEqual([])
  })

  it('complète une semaine creuse avec la suite, jamais au-delà de quatre', () => {
    const { week, later } = buildAgenda(
      ['12', '20', '21', '22', '23'].map((d) => event(d, `2027-01-${d}T09:00:00Z`)),
      'Asia/Tokyo',
      NOW,
    )
    expect(ids(week)).toEqual(['2027-01-12:12'])
    expect(later.flatMap((d) => d.events)).toHaveLength(3)
  })

  /** Stray Kids jouait à Séoul les 1er et 2 janvier 2027 : « Ta semaine » n'en disait rien. */
  it('un concert est de la semaine jusqu’à son dernier soir', () => {
    const concert = (id: string, first: string, last: string) =>
      event(id, `2027-01-${first}T15:00:00Z`, 'concert', `2027-01-${last}T15:00:00Z`)
    const { week, later } = buildAgenda(
      [
        concert('seoul', '08', '09'), // les 9 et 10 à Séoul
        concert('bangkok', '14', '14'),
      ],
      'Asia/Tokyo',
      NOW,
    )
    expect(ids(week)).toEqual(['2027-01-10:seoul', '2027-01-15:bangkok'])
    expect(later).toEqual([])
  })

  it('dans la suite, une tournée n’a que sa prochaine date', () => {
    const concert = (id: string, day: string, group_id: string) => ({
      ...event(id, `2027-01-${day}T15:00:00Z`, 'concert'),
      group_id,
    })
    const { later } = buildAgenda(
      [
        concert('londres', '20', 'aespa'),
        concert('paris', '22', 'aespa'),
        concert('osaka', '24', 'ive'),
        event('album', '2027-01-25T09:00:00Z'),
      ],
      'Asia/Tokyo',
      NOW,
    )
    expect(ids(later)).toEqual(['2027-01-21:londres', '2027-01-25:osaka+album'])
  })
})
