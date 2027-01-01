// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CalendarFilterProvider, useCalendarFilters } from './calendar-filters'
import type { GroupedUpcomingEvent } from '@/lib/events/grouping'

beforeEach(() => vi.stubGlobal('fetch', async () => Response.json({ events: [] })))
afterEach(() => {
  cleanup()
  window.localStorage.clear()
  vi.unstubAllGlobals()
})

const event = (title: string, slug: string, homes?: string[], discreet = false) =>
  ({
    id: title,
    group_id: slug,
    type: 'release',
    title,
    start_at: '2027-01-19T09:00:00Z',
    status: 'confirmed',
    groups: { slug, name: slug, discreet },
    homes,
  }) as unknown as GroupedUpcomingEvent

const MONTH = [
  event('Know', 'lee-know', ['stray-kids']),
  event('Unknown Person', 'iu'),
  event('Quiet Song', 'quiet-soloist', ['quiet-group'], true),
]

function Shown() {
  const { events } = useCalendarFilters()
  return events.map(({ id }) => <li key={id}>{id}</li>)
}

/** Ce que voit un visiteur, selon ce qu'il suit et ce qu'il a coché. */
const shown = (followedSlugs: string[], initialSlugs?: string[]) => {
  render(
    <CalendarFilterProvider
      events={MONTH}
      initialMonth={{ year: 2027, month: 1 }}
      followedSlugs={followedSlugs}
      initialSlugs={initialSlugs}
      allGroups={[]}
      timeZone="Asia/Tokyo"
    >
      <Shown />
    </CalendarFilterProvider>,
  )
  const titles = screen.queryAllByRole('listitem').map((li) => li.textContent)
  cleanup()
  return titles
}

it('qui a choisi Stray Kids voit la sortie de Lee Know', () => {
  expect(shown(['stray-kids'])).toEqual(['Know'])
  expect(shown([], ['stray-kids'])).toEqual(['Know'])
  expect(shown(['lee-know'])).toEqual(['Know'])
  expect(shown(['iu'])).toEqual(['Unknown Person'])
})

it('un artiste discret ne se montre qu’à qui le suit, lui ou son groupe', () => {
  expect(shown([])).toEqual(['Know', 'Unknown Person'])
  window.localStorage.setItem('kstage.filter.groups', '')
  expect(shown(['quiet-group'])).toContain('Quiet Song')
})
