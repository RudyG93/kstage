// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConcertRows } from '@/components/concerts/concert-rows'
import { TourDates } from '@/components/concerts/tour-dates'
import { ReleaseList } from '@/components/events/release-list'
import { buildComebackEntries } from '@/lib/events/comeback-months'
import { toConcertRows } from '@/lib/events/concert-rows'
import { together, type Concert } from '@/lib/events/concerts'
import type { MonthDiscs } from '@/lib/discs/queries'
import type { UpcomingEvent } from '@/lib/events/queries'

/**
 * Retours de Rudy du 2026-12-25 : un nom de site sans lien, un lien vers la page
 * de toute une année, des miniatures qui ne mènent nulle part, des salles liées à
 * un plan sur iPhone et pas ailleurs, une liste dépliée qu'on ne peut plus replier.
 * Ce contrat part des données de ce jour-là et lit l'écran.
 */
afterEach(cleanup)

const release = (name: string, title: string, source_url: string, over = {}) =>
  ({
    id: title,
    slug: null,
    type: 'release',
    status: 'confirmed',
    title,
    start_at: '2026-12-21T09:00:00Z',
    source_url,
    apple_music_id: null,
    apple_music_world_id: null,
    groups: { slug: name.toLowerCase(), artist_slug: null, name, image_url: null },
    ...over,
  }) as UpcomingEvent

type Albums = MonthDiscs['albums']

const linksOf = (events: UpcomingEvent[], country: string | null = null, albums: Albums = []) => {
  const entries = buildComebackEntries(events, '2026-12-25T07:47:00Z', country, {
    albums,
    listed: [],
  })
  const { container } = render(<ReleaseList entries={entries} isPast />)
  return { container, hrefs: [...container.querySelectorAll('a')].map((a) => a.href) }
}

describe('une sortie dit qui, et d’où vient sa date', () => {
  it('le solo d’un membre porte son nom, et la source son logo', () => {
    const wendy = release(
      'Red Velvet',
      'WENDY 4th Mini Album – Gleam Hour (2026)',
      'https://kpop.fandom.com/wiki/Gleam_Hour',
    )
    const { container } = linksOf([wendy])
    expect(container.textContent).toContain('WENDY (Red Velvet)')
    const source = screen.getByRole('link', { name: 'Source: Kpop Wiki' })
    expect(source.title).toBe('Kpop Wiki')
    expect(source.querySelector('svg')).not.toBeNull()
  })
})

describe('une sortie mène au disque', () => {
  const SKZ = release(
    'Stray Kids',
    'Stray Kids Album – SKZ-REPLAY 2026 Pt.2 (2026)',
    'https://en.wikipedia.org/wiki/2026_in_South_Korean_music#2026-12-21_skz',
  )
  const CLASSY = release(
    'CLASSy',
    'CLASSy Digital Single – White Lullaby (2026)',
    'https://kpopofficial.com/album/classy-white-lullaby/',
  )

  it('Apple Music et Spotify, une fois le disque reconnu', () => {
    const { hrefs } = linksOf([{ ...SKZ, apple_music_world_id: 6847935047 }])
    expect(hrefs).toContain('https://geo.music.apple.com/album/6847935047')
    expect(
      hrefs.some((h) => h.startsWith('https://open.spotify.com/search/Stray%20Kids%20SKZ')),
    ).toBe(true)
  })

  // 94 des 223 premiers liens n'existaient que dans la boutique japonaise.
  it('chacun la boutique de son pays, sinon la seule qui ait le disque', () => {
    const [both, japanOnly] = [
      { ...SKZ, apple_music_id: 1, apple_music_world_id: 2 },
      { ...SKZ, apple_music_id: 1 },
    ]
    const store = (one: UpcomingEvent, country: string) =>
      linksOf([one], country).hrefs.find((h) => h.includes('music.apple'))
    expect(store(both, 'JP')).toBe('https://music.apple.com/jp/album/1')
    expect(store(both, 'FR')).toBe('https://geo.music.apple.com/album/2')
    expect(store(japanOnly, 'FR')).toBe('https://music.apple.com/jp/album/1')
    expect(store({ ...SKZ, apple_music_world_id: 2 }, 'JP')).toBe(
      'https://music.apple.com/us/album/2',
    )
  })

  // Depuis Séoul ou Jakarta, le numéro américain mène souvent à une page morte.
  it('en Corée et en Indonésie, le numéro que la discographie y a trouvé', () => {
    const album = (album_id: number, stores: string[], over = {}) => ({
      group_id: 'skz',
      album_id,
      title: 'SKZ-REPLAY 2026 Pt.2',
      kind: 'album',
      released_on: '2026-12-21',
      stores,
      spotify_id: null,
      ...over,
    })
    const known = { ...SKZ, group_id: 'skz', apple_music_world_id: 2 }
    const store = (country: string, albums: Albums) =>
      linksOf([known], country, albums).hrefs.find((h) => h.includes('music.apple'))
    const albums = [album(2, ['us']), album(3, ['kr']), album(4, ['id'])]
    expect(store('KR', albums)).toBe('https://music.apple.com/kr/album/3')
    expect(store('ID', albums)).toBe('https://music.apple.com/id/album/4')
    expect(store('FR', albums)).toBe('https://geo.music.apple.com/album/2')
    // Celui d'un autre, ou d'une autre époque : la seule page sûre, l'américaine.
    for (const other of [{ group_id: 'x' }, { released_on: '2025-12-21' }, { title: 'KARMA' }])
      expect(store('KR', [album(3, ['kr'], other)])).toBe('https://music.apple.com/us/album/2')
  })

  it('jamais un nom de site sans lien, ni la page de toute une année', () => {
    const { container, hrefs } = linksOf([SKZ, CLASSY])
    expect(container.textContent).not.toMatch(/Kpop Official|Wikipedia/)
    expect(hrefs.every((h) => h.includes('/groups/'))).toBe(true)
  })
})

const concert = (city: string, venue: string | null) =>
  ({
    id: `${city}-${venue}`,
    title: `${city} — Zero to All`,
    start_at: '2027-01-15T15:00:00Z',
    end_at: '2027-01-15T15:00:00Z',
    venue,
    city,
    country: 'Japan',
    source_url: null,
    ticket_url: null as string | null,
    group_id: 'stray-kids',
    groups: { slug: 'stray-kids', artist_slug: null, name: 'Stray Kids', image_url: null },
  }) satisfies Omit<Concert, 'acts'>
const rowsOf = (...concerts: Omit<Concert, 'acts'>[]) => toConcertRows(together(concerts), 'en')

describe('un concert mène à sa salle', () => {
  it.each([true, false])('chaque salle a son plan (liste générale : %s)', (showGroup) => {
    render(
      <ConcertRows
        rows={rowsOf(concert('Tokyo', 'Ariake Arena'), concert('Osaka', null))}
        showGroup={showGroup}
      />,
    )
    const maps = screen.getAllByRole<HTMLAnchorElement>('link', { name: /map/ })
    expect(maps.map((a) => new URL(a.href).searchParams.get('query'))).toEqual([
      'Ariake Arena, Tokyo, Japan',
    ])
  })

  it('la miniature mène au groupe, comme son nom', () => {
    const { container } = render(<ConcertRows rows={rowsOf(concert('Tokyo', null))} />)
    const hrefs = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(['/groups/stray-kids#tour-dates', '/groups/stray-kids#tour-dates'])
  })
})

describe('un concert en vente mène à sa billetterie', () => {
  it('un bouton « Billets », là où le concert en a une', () => {
    const onSale = { ...concert('Tokyo', null), ticket_url: 'https://l-tike.com/search/?lcd=84231' }
    render(<ConcertRows rows={rowsOf(onSale, concert('Osaka', null))} />)
    const links = screen.getAllByRole<HTMLAnchorElement>('link', { name: /^Tickets/ })
    expect(links.map((a) => a.href)).toEqual(['https://l-tike.com/search/?lcd=84231'])
  })
})

describe('une liste dépliée se replie', () => {
  it('« Voir plus », puis « Réduire »', () => {
    Element.prototype.scrollIntoView = vi.fn()
    const tour = together(Array.from({ length: 26 }, (_, i) => concert(`Ville ${i}`, null)))
    render(<TourDates concerts={tour} />)
    const last = screen.getByText('Ville 25')
    expect(last.closest('[hidden]')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show 20 more' }))
    expect(last.closest('[hidden]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show less' }))
    expect(last.closest('[hidden]')).not.toBeNull()
  })

  // Un <details> dont le bouton disparaît à l'ouverture ne se referme plus.
  it('aucun bouton ne disparaît à l’ouverture, aucune colonne n’est fixée à part', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.tsx'))
      .map((file) => ({ file, source: readFileSync(join('src', file), 'utf8') }))
    const having = (pattern: RegExp) =>
      files.filter(({ source }) => pattern.test(source)).map(({ file }) => file)
    expect(having(/group-open:hidden/)).toEqual([])
    // `Rail` fait défiler les trois colonnes ensemble : pas d'autre <aside>.
    expect(having(/<aside/)).toEqual(['components/rails/rail-stack.tsx'])
  })
})
