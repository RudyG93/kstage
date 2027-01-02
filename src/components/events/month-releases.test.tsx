// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { buildComebackEntries } from '@/lib/events/comeback-months'
import type { UpcomingEvent } from '@/lib/events/queries'
import { translatorFor } from '@/lib/i18n/dictionaries'
import { MonthReleases } from './month-releases'

vi.mock('#i18n', () => ({ useT: () => translatorFor('fr') }))
afterEach(cleanup)

const release = (id: string, day: string) =>
  ({
    id,
    slug: id,
    group_id: id,
    type: 'release',
    status: 'tentative',
    title: `Disque ${id}`,
    start_at: new Date(`${day}T00:00:00+09:00`).toISOString(),
    source_url: null,
    groups: { slug: id, name: id, artist_slug: null, image_url: null },
  }) as unknown as UpcomingEvent
const ENTRIES = buildComebackEntries([
  release('itzy', '2026-12-22'),
  release('iu', '2027-01-04'),
  release('onf', '2026-12-02'),
])
const titles = () => screen.queryAllByText(/^Disque/).map((link) => link.textContent)
const show = (mine: string[] | null) =>
  render(<MonthReleases entries={ENTRIES} today="2026-12-30" mine={mine} />)
const choose = (name: string) => fireEvent.click(screen.getByRole('radio', { name }))

it('ce qui arrive, puis ce qui est sorti, du plus récent au plus ancien', () => {
  show(null)
  expect(titles()).toEqual(['Disque iu', 'Disque itzy', 'Disque onf'])
  // Qui ne suit personne n'a rien à filtrer.
  expect(screen.queryByRole('radiogroup')).toBeNull()
})

it('d’un geste, mes groupes, et retour', () => {
  show(['onf'])
  choose('Mes groupes')
  expect(titles()).toEqual(['Disque onf'])
  choose('Tous')
  expect(titles()).toHaveLength(3)
})

it('rien ce mois-ci : il le dit', () => {
  show([])
  choose('Mes groupes')
  expect(titles()).toEqual([])
  expect(screen.getByText('Rien de tes groupes ce mois-ci.')).toBeTruthy()
  // Le choix est gardé, mais je ne suis plus personne : tout revient.
  cleanup()
  show(null)
  expect(titles()).toHaveLength(3)
})
