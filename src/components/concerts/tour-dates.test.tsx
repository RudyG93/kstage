// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { Concert } from '@/lib/events/concerts'
import { TourDates } from './tour-dates'

const EXO = { slug: 'exo', artist_slug: null, name: 'EXO', image_url: null, group_id: 'exo' }
const concert = (city: string, tour: string, day: string): Concert => ({
  id: `${city}-${tour}`,
  group_id: 'exo',
  title: `${city} — ${tour}`,
  start_at: `${day}T15:00:00+00:00`,
  end_at: `${day}T15:00:00+00:00`,
  venue: null,
  city,
  country: 'Japan',
  source_url: null,
  ticket_url: null,
  groups: EXO,
  acts: [EXO],
})

it('dit de quelle tournée il s’agit : une fois, ou à chaque date s’il y en a plusieurs', () => {
  const kase = [
    concert('Tokyo', 'Silent City (EXO-KASE)', '2027-02-03'),
    concert('Osaka', 'Silent City (EXO-KASE)', '2027-02-08'),
  ]
  const { unmount } = render(<TourDates concerts={kase} />)
  expect(screen.getAllByText('Silent City (EXO-KASE)')).toHaveLength(1)
  unmount()

  render(<TourDates concerts={[...kase, concert('Nagoya', 'EXhOrizon', '2027-03-01')]} />)
  expect(screen.getAllByText(/Silent City \(EXO-KASE\)/)).toHaveLength(2)
  expect(screen.getByText(/EXhOrizon/)).toBeDefined()
})
