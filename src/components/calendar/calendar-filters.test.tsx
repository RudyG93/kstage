// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CalendarEvents, CalendarFilterProvider, useCalendarFilters } from './calendar-filters'
import { FilterChips } from './filter-chips'
import type { GroupedUpcomingEvent } from '@/lib/events/grouping'

vi.mock('next/navigation', () => import('../../../tests/helpers/live-address'))

const open = (address: string) => window.history.replaceState(null, '', address)
beforeEach(() => {
  open('/calendar')
  vi.stubGlobal('fetch', async () => Response.json({ events: [] }))
})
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
const shown = (followedSlugs: string[], address = '/calendar') => {
  open(address)
  render(
    <CalendarFilterProvider
      events={MONTH}
      initialMonth={{ year: 2027, month: 1 }}
      followedSlugs={followedSlugs}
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
  expect(shown([], '/calendar?group=stray-kids')).toEqual(['Know'])
  expect(shown(['lee-know'])).toEqual(['Know'])
  expect(shown(['iu'])).toEqual(['Unknown Person'])
})

it('un artiste discret ne se montre qu’à qui le suit, lui ou son groupe', () => {
  expect(shown([])).toEqual(['Know', 'Unknown Person'])
  window.localStorage.setItem('kstage.filter.groups', '')
  expect(shown(['quiet-group'])).toContain('Quiet Song')
})

/** La page de janvier, ouverte à cette adresse. `zone` : les mois chargés se gardent d'un test à l'autre. */
const openPage = (address: string, zone: string) => {
  open(address)
  return render(
    <CalendarFilterProvider
      events={MONTH}
      initialMonth={{ year: 2027, month: 1 }}
      followedSlugs={[]}
      allGroups={[]}
      timeZone={zone}
    >
      <FilterChips />
      <CalendarEvents />
    </CalendarFilterProvider>,
  )
}
const march = (id: string, type: string) =>
  ({ ...event(id, 'iu'), type, start_at: '2027-03-12T15:00:00Z' }) as GroupedUpcomingEvent

// Ouvrir un concert de mars, revenir : le calendrier montrait janvier, sans le filtre ni le jour.
it('revient d’une page au même mois, au même jour et aux mêmes types', async () => {
  const months = vi.fn(async () =>
    Response.json({ events: [march('Encore', 'concert'), march('Debut Stage', 'release')] }),
  )
  vi.stubGlobal('fetch', months)
  const page = openPage('/calendar', 'Europe/Paris')
  fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
  fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
  await screen.findByText('Encore')
  fireEvent.click(screen.getByRole('button', { name: 'Concert' }))
  fireEvent.click(screen.getByRole('button', { name: /^Mar 13, / }))
  const address = window.location.search
  page.unmount()

  // La page d'à côté n'a pas encore répondu : tout est déjà là.
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  openPage(`/calendar${address}`, 'Europe/Paris')
  expect(screen.getByText('Mar 2027')).toBeInTheDocument()
  expect(screen.getByText('Encore')).toBeInTheDocument()
  expect(screen.queryByText('Debut Stage')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: /^Mar 13, / })).toHaveAttribute('aria-pressed', 'true')
})

// « Rien ce mois-ci », le temps que le mois arrive, et pour toujours sans réseau.
it('ne dit « rien ce mois-ci » qu’une fois le mois arrivé', async () => {
  const nothing = /^No events this month|^Nothing this month/
  vi.stubGlobal('fetch', async () => Response.error())
  openPage('/calendar?month=2027-05', 'Asia/Dubai')
  expect(screen.queryByText(nothing)).not.toBeInTheDocument()
  expect(screen.queryByText(/^\d+ events?$/)).not.toBeInTheDocument()

  await screen.findByText('This month could not be loaded.')
  vi.stubGlobal('fetch', async () => Response.json({ events: [] }))
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await screen.findByText('No events this month.')
})

it('un filtre qui cache tout propose de tout montrer', () => {
  openPage('/calendar?type=concert', 'Asia/Tokyo')
  fireEvent.click(screen.getByRole('button', { name: 'Show everything' }))
  expect(window.location.search).toBe('')
  expect(screen.getByText('Know')).toBeInTheDocument()
})

it('s’ouvre même quand le navigateur refuse tout stockage', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('denied', 'SecurityError')
  })
  expect(shown(['iu'])).toEqual(['Unknown Person'])
  vi.restoreAllMocks()
})
