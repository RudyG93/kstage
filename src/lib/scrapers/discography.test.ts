import { describe, expect, it, vi } from 'vitest'
import { fakeDb, type Row } from '../../../tests/helpers/fake-db'
import { isSameArtist, parseDiscs, refreshDiscographies } from './discography'
import type { mbFetch } from './musicbrainz'

const link = (resource: string, ended = false) => ({ type: 'streaming', ended, url: { resource } })
const spotify = (id: string, ended = false) => link(`https://open.spotify.com/album/${id}`, ended)
const edition = (
  [id, title, type, date, secondary = []]: [string, string, string, string, string[]?],
  country: string | null,
  relations: object[] = [],
) => ({
  title,
  date,
  country,
  relations,
  'release-group': {
    id,
    title,
    'primary-type': type,
    'secondary-types': secondary,
    'first-release-date': date,
  },
})

// Vraies réponses de MusicBrainz (XLOV, 27/12/2026), réduites à ce qu'on lit.
const UXLXVE: [string, string, string, string] = ['uxlxve', 'UXLXVE', 'EP', '2025-11-05']
const I_GOD: [string, string, string, string] = ['igod', 'I,God', 'EP', '2026-05-27']
const XLOV = [
  edition(UXLXVE, 'KR'),
  edition(I_GOD, 'XW', [link('https://music.apple.com/us/album/6770522253')]),
  edition(UXLXVE, 'XW', [
    spotify('06fkAvfJw3XKoHoUxdRwQ4'),
    link('https://www.deezer.com/album/837633552'),
    link('https://music.apple.com/us/album/1846040733'),
  ]),
]

describe('parseDiscs', () => {
  it('une ligne par disque, le plus récent d’abord, avec ses adresses', () => {
    expect(parseDiscs(XLOV)).toEqual([
      {
        mbid: 'igod',
        title: 'I,God',
        kind: 'ep',
        released_on: '2026-05-27',
        spotify_id: null,
        apple_music_id: 6770522253,
      },
      {
        mbid: 'uxlxve',
        title: 'UXLXVE',
        kind: 'ep',
        released_on: '2025-11-05',
        spotify_id: '06fkAvfJw3XKoHoUxdRwQ4',
        apple_music_id: 1846040733,
      },
    ])
  })

  it('préfère l’édition mondiale, et ignore une page fermée', () => {
    const [disc] = parseDiscs([
      edition(UXLXVE, 'JP', [spotify('JJJJJJJJJJJJJJJJJJJJJJ')]),
      edition(UXLXVE, 'XW', [
        spotify('FFFFFFFFFFFFFFFFFFFFFF', true),
        spotify('WWWWWWWWWWWWWWWWWWWWWW'),
      ]),
    ])
    expect(disc.spotify_id).toBe('WWWWWWWWWWWWWWWWWWWWWW')
  })

  it('date le disque de son édition en ligne', () => {
    // aespa, « MY WORLD » : 1er janvier dans la fiche, 8 mai en vrai.
    const online = edition(['w', 'MY WORLD', 'EP', '2023-01-01'], 'XW', [
      spotify('69xF8jTd0c4Zoo7DT3Rwrn'),
    ])
    const [disc] = parseDiscs([{ ...online, date: '2023-05-08' }])
    expect(disc.released_on).toBe('2023-05-08')
  })

  it('le single du même nom que l’album n’est pas un deuxième disque', () => {
    const LINK = [spotify('46slN6OuQu3lRKvfUeIBOW')]
    const discs = parseDiscs([
      edition(['a', 'LEMONADE', 'Album', '2026-05-29'], 'XW', LINK),
      edition(['b', 'LEMONADE', 'Single', '2026-05-29'], 'XW', LINK),
      edition(['c', 'WDA (Whole Different Animal)', 'Single', '2026-05-11'], 'XW', LINK),
    ])
    expect(discs.map((d) => d.mbid)).toEqual(['a', 'c'])
  })

  it('écarte remix, lives et bandes originales, garde une compilation', () => {
    const LINK = [spotify('46slN6OuQu3lRKvfUeIBOW')]
    const discs = parseDiscs([
      edition(['r', 'Remixes', 'Single', '2026-01-02', ['Remix']], 'XW', LINK),
      edition(['o', 'Keychain', 'Single', '2026-02-27', ['Soundtrack']], 'XW', LINK),
      edition(['k', 'SKZ-REPLAY 2026', 'Album', '2026-12-17', ['Compilation']], 'XW', LINK),
    ])
    expect(discs.map((d) => d.mbid)).toEqual(['k'])
  })
})

describe('isSameArtist', () => {
  const songs = [{ title: 'No pressure', day: '2024-02-28' }]

  it('même titre, mêmes jours : c’est lui', () => {
    expect(isSameArtist(songs, [{ title: 'No Pressure', date: '2024-03-01' }])).toBe(true)
  })

  it('un homonyme qui a aussi chanté « No Pressure », dix ans plus tôt', () => {
    expect(isSameArtist(songs, [{ title: 'No Pressure', date: '2014-03-01' }])).toBe(false)
    expect(isSameArtist(songs, [{ title: 'No Pressure', date: '2024' }])).toBe(false)
  })
})

describe('refreshDiscographies', () => {
  const group = (over: Row) => ({
    id: 'g',
    name: 'XLOV',
    image_url: 'x',
    part_of: null,
    mbid: null,
    links: { spotify: 'https://open.spotify.com/artist/2b8aDRZFgUGWiUGchpWsyC?si=abc' },
    ...over,
  })
  /** Répond selon le début de l'adresse demandée. */
  const answers = (table: Record<string, unknown>) =>
    vi.fn(async (path: string) => {
      const key = Object.keys(table).find((start) => path.startsWith(start))
      if (!key) throw new Error(`demande imprévue : ${path}`)
      return table[key]
    }) as unknown as typeof mbFetch & ReturnType<typeof vi.fn>

  it('retrouve l’artiste par son lien Spotify et range ses disques', async () => {
    const tables: Record<string, Row[]> = { groups: [group({})], discs: [] }
    const read = answers({
      '/url': { relations: [{ artist: { id: 'mb-xlov' } }] },
      '/artist/mb-xlov': {
        relations: [
          { 'target-type': 'url', url: { resource: 'https://www.tiktok.com/@xlov' } },
          { 'target-type': 'url', url: { resource: 'https://open.spotify.com/artist/autre' } },
        ],
      },
      '/release?artist=mb-xlov': { releases: XLOV, 'release-count': XLOV.length },
    })

    const result = await refreshDiscographies(fakeDb(tables), { read })

    expect(result).toMatchObject({ read: 1, error: null, unknown: [] })
    expect(read.mock.calls[0][0]).toContain('artist%2F2b8aDRZFgUGWiUGchpWsyC&inc')
    expect(tables.discs.map((d) => [d.group_id, d.title])).toEqual([
      ['g', 'I,God'],
      ['g', 'UXLXVE'],
    ])
    expect(tables.groups[0]).toMatchObject({
      mbid: 'mb-xlov',
      // Un lien nouveau s'ajoute, un lien choisi reste.
      links: {
        spotify: 'https://open.spotify.com/artist/2b8aDRZFgUGWiUGchpWsyC?si=abc',
        tiktok: 'https://www.tiktok.com/@xlov',
      },
    })
  })

  it('sans lien, entre deux homonymes, choisit celui qui a sorti nos clips', async () => {
    const tables: Record<string, Row[]> = {
      groups: [group({ name: 'BESTie', links: {} })],
      events: [
        {
          group_id: 'g',
          type: 'mv',
          hidden: false,
          title: '베스티(BESTie) - Hot Baby(핫 베이비) (Music Video)',
          start_at: '2014-07-28T03:00:00Z',
        },
      ],
      discs: [],
    }
    const read = answers({
      '/artist?query': {
        artists: [
          { id: 'vancouver', name: 'BESTiE', score: 100 },
          { id: 'seoul', name: 'BESTie', score: 95, country: 'KR' },
        ],
      },
      '/release?artist=vancouver': { releases: [{ title: 'Hot Baby', date: '2003-01-01' }] },
      '/release?artist=seoul': {
        releases: [edition(['hot', 'Hot Baby', 'EP', '2014-07-28'], 'XW', XLOV[2].relations)],
        'release-count': 1,
      },
      '/artist/seoul': { relations: [] },
    })

    const result = await refreshDiscographies(fakeDb(tables), { read })

    expect(result.error).toBeNull()
    expect(tables.groups[0].mbid).toBe('seoul')
    expect(tables.discs.map((d) => d.title)).toEqual(['Hot Baby'])
  })

  it('une panne chez eux n’efface rien', async () => {
    const kept = { group_id: 'g', mbid: 'uxlxve', title: 'UXLXVE' }
    const run = async (answer: unknown) => {
      const tables = { groups: [group({ mbid: 'mb-xlov' })], discs: [kept] as Row[] }
      await refreshDiscographies(fakeDb(tables), {
        read: answers({ '/release?artist=mb-xlov': answer }),
      })
      return tables.discs
    }
    expect(await run(null)).toEqual([kept])
    expect(await run({ releases: [], 'release-count': 0 })).toEqual([kept])
  })
})
