// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, it, expect, vi } from 'vitest'

vi.mock('next/navigation', () => import('../../../tests/helpers/live-address'))

import { CalendarMonth } from './calendar-month'
import { useCalendarView } from './use-calendar-view'
import type { UpcomingEvent } from '@/lib/events/queries'

function makeEvent(overrides: Partial<UpcomingEvent> = {}): UpcomingEvent {
  return {
    id: 'a',
    slug: 'aespa-whiplash-mv',
    title: 'Whiplash',
    type: 'mv',
    start_at: '2026-06-17T09:00:00Z', // 18:00 KST, 17 juin
    status: 'confirmed',
    episode_number: null,
    source_url: null,
    groups: {
      slug: 'aespa',
      name: 'aespa',
      color_hex: '#5b5bf0',
      image_url: null,
      image_landscape: null,
      banner_url: null,
    },
    ...overrides,
  } as unknown as UpcomingEvent
}

const JUNE = { year: 2026, month: 6 }

/** Le mois et le jour viennent de l'adresse, comme sur la page. */
function Calendar({ events, timeZone }: { events: UpcomingEvent[]; timeZone: string }) {
  const { month, day } = useCalendarView(JUNE)
  return <CalendarMonth month={month} day={day} events={events} timeZone={timeZone} />
}

beforeEach(() => window.history.replaceState(null, '', '/calendar'))

describe('CalendarMonth', () => {
  it('renders the page heading and the month pager', () => {
    render(<Calendar events={[]} timeZone="Asia/Seoul" />)
    expect(screen.getByRole('heading', { name: 'Calendar' })).toBeInTheDocument()
    expect(screen.getByText('Jun 2026')).toBeInTheDocument()
  })

  it('change de mois et oublie le jour choisi, puis revient à aujourd’hui', async () => {
    window.history.replaceState(null, '', '/calendar?month=2026-06&day=2026-06-17&type=mv')
    render(<Calendar events={[makeEvent()]} timeZone="Asia/Seoul" />)
    expect(screen.getByLabelText(/Jun 17, 1 event/)).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByText('Jul 2026')).toBeInTheDocument()
    expect(window.location.search).toBe('?month=2026-07&type=mv')

    await userEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(screen.queryByRole('button', { name: 'Today' })).not.toBeInTheDocument()
  })

  it('maps events to their KST day cell and lists them below the grid', async () => {
    render(<Calendar events={[makeEvent()]} timeZone="Asia/Seoul" />)
    // 09:00Z → 18:00 KST le 17 → la cellule du 17 porte 1 event.
    expect(screen.getByLabelText(/Jun 17, 1 event/)).toBeInTheDocument()
    // La liste par jour sous la grille montre l'event (sans clic).
    expect(screen.getByText(/Whiplash/)).toBeInTheDocument()
  })

  it('shows the empty message when selecting a day without events', async () => {
    render(<Calendar events={[makeEvent()]} timeZone="Asia/Seoul" />)
    await userEvent.click(screen.getByLabelText(/Jun 2, 0 events/))
    expect(screen.getByText('No events this day.')).toBeInTheDocument()
  })

  it('garde un anniversaire sur sa date civile en vue Paris (pas de glissement à J-1)', () => {
    // Anniversaire du 17 juin, ancré minuit KST = 16 juin 15:00Z. Sans la
    // sémantique date-pure, la vue Europe/Paris le rangeait dans la cellule
    // du 16 (bug du 2026-07-17 : Wonwoo affiché la veille).
    const bday = makeEvent({
      id: 'anniv-1',
      type: 'anniversary',
      title: 'Wonwoo — 30',
      start_at: '2026-06-16T15:00:00Z',
    })
    render(<Calendar events={[bday]} timeZone="Europe/Paris" />)
    expect(screen.getByLabelText(/Jun 17, 1 event/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Jun 16, 0 events/)).toBeInTheDocument()
  })

  it('lit un event à heure réelle dans le fuseau du viewer (00:30 KST = la veille au soir à Paris)', () => {
    // 15:30Z le 17 = 00:30 KST le 18, mais 17:30 le 17 à Paris.
    const show = makeEvent({ id: 'show-1', start_at: '2026-06-17T15:30:00Z' })
    render(<Calendar events={[show]} timeZone="Europe/Paris" />)
    expect(screen.getByLabelText(/Jun 17, 1 event/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Jun 18, 0 events/)).toBeInTheDocument()
  })

  /** Un tiers des concerts durent plusieurs soirs : le second, le calendrier était vide. */
  it('marque chaque soir d’un concert, et ne l’écrit qu’une fois dans la liste', async () => {
    const concert = makeEvent({
      id: 'seoul',
      type: 'concert',
      title: 'Seoul — Run It',
      start_at: '2026-06-18T15:00:00Z', // du 19 au 21 juin, à Séoul
      end_at: '2026-06-20T15:00:00Z',
    })
    render(<Calendar events={[concert]} timeZone="Europe/Paris" />)
    for (const day of [19, 20, 21]) screen.getByLabelText(`Jun ${day}, 1 event`)
    screen.getByLabelText('Jun 18, 0 events')
    screen.getByLabelText('Jun 22, 0 events')
    expect(screen.getAllByText('Seoul — Run It')).toHaveLength(1)

    await userEvent.click(screen.getByLabelText('Jun 21, 1 event'))
    expect(screen.getAllByText('Seoul — Run It')).toHaveLength(1)
    expect(screen.queryByText('No events this day.')).not.toBeInTheDocument()
  })

  it('place les sorties avant les anniversaires, réunis sur une ligne', () => {
    const at = '2026-06-16T15:00:00Z'
    const events = [
      makeEvent({ id: 'b1', type: 'anniversary', title: 'Wonwoo — 30', start_at: at }),
      makeEvent({ id: 'b2', type: 'anniversary', title: 'Karina — 26', start_at: at }),
      makeEvent({ id: 'mv' }),
    ]
    const { container } = render(<Calendar events={events} timeZone="Asia/Seoul" />)
    const text = container.textContent ?? ''
    expect(text.indexOf('Whiplash')).toBeLessThan(text.indexOf('Wonwoo — 30'))
    expect(screen.getByLabelText('Birthdays')).toBeInTheDocument()
  })
})
