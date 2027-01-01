// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConcertMonths } from '@/components/concerts/concert-months'
import { toConcertMonths } from '@/lib/events/concert-rows'
import type { Concert } from '@/lib/events/concerts'
import { translatorFor } from '@/lib/i18n/dictionaries'

vi.mock('#i18n', () => ({ useT: () => translatorFor('fr') }))
afterEach(cleanup)

const on = (day: string, name: string, city = 'Tokyo') =>
  ({
    id: `${day}-${name}-${city}`,
    start_at: `${day}T15:00:00Z`,
    end_at: `${day}T15:00:00Z`,
    title: `${city} — Run It`,
    city,
    country: 'Japan',
    venue: null,
    source_url: null,
    ticket_url: null,
    groups: { slug: name.toLowerCase(), artist_slug: null, name, image_url: null },
  }) as Concert

const tour = (month: string, count: number, name: string) =>
  Array.from({ length: count }, (_, i) => on(`2027-${month}-10`, name, `Ville ${month}-${i}`))
const show = (concerts: Concert[], mine: string[] = []) =>
  render(<ConcertMonths months={toConcertMonths(concerts, 'fr')} mine={mine} />)
const openMonths = () =>
  screen.getAllByRole('button', { expanded: true }).map((button) => button.firstChild?.textContent)

describe('les concerts, mois par mois', () => {
  const many = [...tour('01', 80, 'ATEEZ'), ...tour('02', 60, 'NMIXX'), ...tour('03', 40, 'IVE')]

  it('une longue liste s’ouvre sur les deux prochains mois ; les autres, d’un geste', () => {
    show(many)
    expect(openMonths()).toEqual(['janvier 2027', 'février 2027'])
    expect(screen.queryByText('Ville 03-0', { exact: false })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /mars 2027/ }))
    expect(screen.getAllByText('IVE')).toHaveLength(40)
  })

  it('une liste courte est toute ouverte, et sans groupe suivi il n’y a rien à choisir', () => {
    show([...tour('01', 2, 'ATEEZ'), ...tour('02', 2, 'NMIXX'), ...tour('03', 2, 'IVE')])
    expect(openMonths()).toHaveLength(3)
    expect(screen.queryByRole('radio')).toBeNull()
  })

  it('« Mes groupes » ne garde que les miens, tous les mois ouverts', () => {
    show(many, ['/groups/ive#tour-dates'])
    fireEvent.click(screen.getByRole('radio', { name: 'Mes groupes' }))
    expect(openMonths()).toEqual(['mars 2027'])
    expect(screen.queryByText('ATEEZ')).toBeNull()
  })
})
