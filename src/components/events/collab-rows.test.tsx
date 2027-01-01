// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { buildComebackEntries } from '@/lib/events/comeback-months'
import { foldEvents } from '@/lib/events/grouping'
import type { UpcomingEvent } from '@/lib/events/queries'
import { QueueRow } from './queue-row'
import { ReleaseList } from './release-list'

afterEach(cleanup)

const song = (name: string, slug: string, title = 'Lowkey') =>
  ({
    id: slug,
    slug: `${slug}-lowkey`,
    type: 'release',
    status: 'tentative',
    title,
    start_at: '2026-11-29T15:00:00Z',
    source_url: 'https://kpop.fandom.com/wiki/Lowkey',
    groups: { slug, name, artist_slug: null, image_url: null },
  }) as unknown as UpcomingEvent
const LOWKEY = [
  // Kpop Official écrit toute l'affiche dans le titre : elle ne se répète pas à chaque nom.
  song('PLAVE', 'plave', 'HYOJIN x PLAVE Single – Lowkey (2026)'),
  song('ONF', 'onf', 'Hyojin – Lowkey'),
]

// Une chanson à plusieurs tenait une ligne par artiste (2027-01-02).
it('au calendrier : une ligne, tous les noms, et sa page', () => {
  const [row, ...rest] = foldEvents(LOWKEY)
  expect(rest).toEqual([])
  render(<QueueRow event={row} timeZone="Asia/Tokyo" lineupDisplay="full" />)
  const link = screen.getByRole('link')
  expect(link.textContent).toContain('Lowkey')
  expect(link.textContent).toContain('· PLAVE, Hyojin (ONF)')
  expect(link.getAttribute('href')).toBe('/comeback/plave-lowkey')
})

it('sur la page du mois : chaque nom mène à sa page, et le format est écrit', () => {
  const kinds = new Map([['plave', 'single' as const]])
  const entries = buildComebackEntries(LOWKEY, undefined, null, undefined, kinds)
  render(<ReleaseList entries={entries} isPast />)
  expect(screen.getByRole('listitem').textContent).toContain('LowkeyPLAVE, Hyojin (ONF) · Single')
  const links = screen.getAllByRole('link').map((link) => link.getAttribute('href'))
  expect(screen.getAllByText('Lowkey')).toHaveLength(1)
  expect(links).toEqual(expect.arrayContaining(['/groups/plave', '/groups/onf']))
})
