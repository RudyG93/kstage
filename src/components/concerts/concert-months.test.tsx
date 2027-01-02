// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConcertMonths } from '@/components/concerts/concert-months'
import { toConcertMonths } from '@/lib/events/concert-rows'
import { together, type Concert } from '@/lib/events/concerts'
import { translatorFor } from '@/lib/i18n/dictionaries'

vi.mock('#i18n', () => ({ useT: () => translatorFor('fr') }))
afterEach(cleanup)

type OneAct = Omit<Concert, 'acts'>

const on = (day: string, name: string, city = 'Tokyo', venue: string | null = null) =>
  ({
    id: `${day}-${name}-${city}`,
    start_at: `${day}T15:00:00Z`,
    end_at: `${day}T15:00:00Z`,
    title: `${city} — Run It`,
    city,
    country: 'Japan',
    venue,
    source_url: null,
    ticket_url: null,
    group_id: name,
    groups: { slug: name.toLowerCase(), artist_slug: null, name, image_url: null },
  }) satisfies OneAct

const tour = (month: string, count: number, name: string) =>
  Array.from({ length: count }, (_, i) => on(`2027-${month}-10`, name, `Ville ${month}-${i}`))
const show = (concerts: OneAct[], mine: string[] = []) =>
  render(<ConcertMonths months={toConcertMonths(together(concerts), 'fr')} mine={mine} />)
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
    // Le choix est gardé, mais je ne suis plus personne : tout revient.
    cleanup()
    show(many)
    expect(screen.getAllByText('ATEEZ')).toHaveLength(80)
  })

  // 2027-01-02 : « RBW Family Concert » s'écrivait quatre fois de suite, une par artiste.
  it('un concert à plusieurs ne prend qu’une ligne, avec tous ses artistes', () => {
    show([
      on('2027-02-12', 'ONEWE', 'Taipei', 'NTSU Arena'),
      on('2027-02-12', 'XLOV', 'Taipei', 'NTSU Arena'),
      // Même titre, même soir, même ville, mais ailleurs, ou on ne sait où.
      on('2027-02-12', 'IVE', 'Taipei', 'Taipei Arena'),
      on('2027-02-12', 'ITZY', 'Taipei'),
      on('2027-02-12', 'NMIXX', 'Taipei'),
    ])
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(4)
    expect(rows[0]).toHaveTextContent('Run ItONEWE, XLOVNTSU Arena (plan), Taipei, Japon')
    expect(screen.getByRole('button', { name: /février 2027/ })).toHaveTextContent('4 dates')
  })

  it('… et reste dans « Mes groupes » dès que j’en suis un', () => {
    const shared = ['ONEWE', 'XLOV'].map((name) => on('2027-02-12', name, 'Taipei', 'NTSU Arena'))
    show(shared, ['/groups/xlov#tour-dates'])
    fireEvent.click(screen.getByRole('radio', { name: 'Mes groupes' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'XLOV' })).toHaveAttribute(
      'href',
      '/groups/xlov#tour-dates',
    )
  })
})
