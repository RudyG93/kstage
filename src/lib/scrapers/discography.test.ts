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

  // Ses disques ont changé de maison : ils sont revenus en ligne cinq ans après.
  it('un disque remis en ligne garde le jour où il est sorti', () => {
    const online = edition(['m', '[12:00]', 'EP', '2020-10-19'], 'XW', [
      spotify('3AWcyHmEeQneo7u5k3VNYf'),
    ])
    const [disc] = parseDiscs([{ ...online, date: '2025-10-01' }])
    expect(disc.released_on).toBe('2020-10-19')
  })

  // Vraies fiches de ZEROBASEONE, le 27/12/2026.
  it('liste un album sans adresse, pas un brouillon ni un single promo', () => {
    const discs = parseDiscs([
      edition(['nsn', 'NEVER SAY NEVER', 'Album', '2025-09-01'], 'XW'),
      edition(['asc', 'Ascend-', 'EP', '2026-05-18'], 'XW', [
        link('https://open.spotify.com/prerelease/77bgLltthVpWW4Gqmiq6E9'),
      ]),
      edition(['kai', '回帰 Love', 'EP', '2026'], 'JP'),
      edition(['sla', 'SLAM DUNK', 'Single', '2025-07-23'], 'XW'),
    ])
    expect(discs.map((d) => d.mbid)).toEqual(['asc', 'nsn'])
    expect(discs.map((d) => d.spotify_id)).toEqual([null, null])
  })

  it('un disque annoncé n’est pas encore un disque', () => {
    const soon = edition(['s', 'Soon', 'EP', '2027-01-11'], 'XW', [
      spotify('46slN6OuQu3lRKvfUeIBOW'),
    ])
    expect(parseDiscs([soon], '2027-01-10')).toEqual([])
    expect(parseDiscs([soon], '2027-01-11')).toHaveLength(1)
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

  it('écarte remix, lives et bandes originales, garde compilations et mixtapes', () => {
    const LINK = [spotify('46slN6OuQu3lRKvfUeIBOW')]
    const discs = parseDiscs([
      edition(['r', 'Remixes', 'Single', '2026-01-02', ['Remix']], 'XW', LINK),
      edition(['o', 'Keychain', 'Single', '2026-02-27', ['Soundtrack']], 'XW', LINK),
      edition(['k', 'SKZ-REPLAY 2026', 'Album', '2026-12-17', ['Compilation']], 'XW', LINK),
      edition(['h', '合 (HOP)', 'Album', '2024-12-13', ['Mixtape/Street']], 'XW', LINK),
    ])
    expect(discs.map((d) => d.mbid)).toEqual(['k', 'h'])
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

// Vraies réponses de Spotify, le 27/12/2026.
// Vraies éditions d'EXO et d'aespa, le 27/12/2026 : un groupe d'éditions, plusieurs disques.
describe('parseDiscs : une réédition est un disque à elle', () => {
  const work = (title: string, date: string, type = 'Album') => ({
    id: title,
    title,
    'primary-type': type,
    'secondary-types': [],
    'first-release-date': date,
  })
  const online = (
    [title, note, date, page]: [string, string, string, string],
    group: ReturnType<typeof work>,
  ) => ({
    id: `${title}-${date}`,
    title,
    disambiguation: note,
    date,
    country: 'XW',
    'release-group': group,
    relations: [spotify(page.padEnd(22, '0'))],
  })
  const shown = (releases: object[]) =>
    parseDiscs(releases).map((disc) => [disc.title, disc.released_on, disc.spotify_id?.slice(0, 5)])

  it('« EXODUS » et « LOVE ME RIGHT », chacun sa page ; jamais la version chinoise', () => {
    const exodus = work('EXODUS', '2015-03-30')
    expect(
      shown([
        online(['EXODUS', 'Chinese version', '2015-03-30', '5qYVl'], exodus),
        online(['LOVE ME RIGHT', 'Korean version', '2015-06-03', '1LAtX'], exodus),
        online(['EXODUS', 'Korean version', '2015-03-30', '783a1'], exodus),
        online(['LOVE ME RIGHT', 'Chinese version', '2015-06-03', '2aBcD'], exodus),
      ]),
    ).toEqual([
      ['LOVE ME RIGHT', '2015-06-03', '1LAtX'],
      ['EXODUS', '2015-03-30', '783a1'],
    ])
  })

  it('« XOXO » : la seule page en ligne est celle de la réédition, et le dit', () => {
    const xoxo = work('XOXO', '2013-06-03')
    expect(shown([online(['XOXO', 'repackage', '2013-08-05', '4qduC'], xoxo)])).toEqual([
      ['XOXO (Repackage)', '2013-08-05', '4qduC'],
    ])
  })

  it('le même jour sous deux noms : un seul disque, et pas sa vidéo de danse', () => {
    const wish = work('세가지 소원 (Wish Tree)', '2015-12-18', 'Single')
    const wda = work('WDA (Whole Different Animal)', '2026-05-11', 'Single')
    expect(
      shown([
        online(['세가지 소원 (Wish Tree)', '', '2015-12-18', '69a7Y'], wish),
        online(['Wish Tree', '', '2015-12-18', '7zzzz'], wish),
        online(
          ['WDA (Whole Different Animal) (performance video)', '', '2026-05-23', '0RaZU'],
          wda,
        ),
        online(['WDA (Whole Different Animal)', '', '2026-05-11', '6IttH'], wda),
      ]),
    ).toEqual([
      ['WDA (Whole Different Animal)', '2026-05-11', '6IttH'],
      ['세가지 소원 (Wish Tree)', '2015-12-18', '69a7Y'],
    ])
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
      // Une seule adresse demandée : ils rendent l'adresse, pas une liste.
      '/url': {
        resource: 'https://open.spotify.com/artist/2b8aDRZFgUGWiUGchpWsyC',
        relations: [{ artist: { id: 'mb-xlov', country: 'KR' } }],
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
    expect(tables.groups[0].mbid).toBe('mb-xlov')
    // Deux demandes, pas trois : à ce rythme, une de plus par artiste coûte des jours.
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('retrouve tous les artistes en une demande, et lit d’abord les plus suivis', async () => {
    const SPOTIFY = { ive: 'i'.repeat(22), iu: 'u'.repeat(22), exo: 'e'.repeat(22) }
    const one = (id: keyof typeof SPOTIFY, over: Row = {}) =>
      group({
        id,
        name: id,
        links: { spotify: `https://open.spotify.com/artist/${SPOTIFY[id]}` },
        ...over,
      })
    const tables: Record<string, Row[]> = {
      groups: [one('ive', { discs_checked_at: '2026-01-05T04:26:00Z' }), one('iu'), one('exo')],
      sources: [
        { group_id: 'iu', channel_id: 'c1', url: 'a', subscriber_count: 9 },
        { group_id: 'exo', channel_id: 'c2', url: 'b', subscriber_count: 5 },
      ],
      group_follow_counts: [{ group_id: 'exo', follows: 1 }],
      discs: [],
    }
    const read = answers({
      '/url': {
        urls: Object.entries(SPOTIFY).map(([id, spotifyId]) => ({
          resource: `https://open.spotify.com/artist/${spotifyId}`,
          relations: [{ artist: { id: `mb-${id}`, country: 'KR' } }],
        })),
      },
      '/release?artist=': { releases: [], 'release-count': 0 },
    })

    await refreshDiscographies(fakeDb(tables), { read })

    const asked = read.mock.calls.map(([path]) => String(path))
    expect(asked.filter((path) => path.startsWith('/url'))).toHaveLength(1)
    // Suivi, puis connu, puis celui qu'on vient de lire.
    expect(asked.slice(1).map((path) => /artist=mb-(\w+)/.exec(path)?.[1])).toEqual([
      'exo',
      'iu',
      'ive',
    ])
  })

  it('sans lien, entre deux homonymes, choisit celui qui a sorti nos clips', async () => {
    const tables: Record<string, Row[]> = {
      groups: [group({ name: 'BESTie', links: { instagram: 'https://www.instagram.com/bestie' } })],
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
      '/url': null,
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
      '/artist/seoul': {
        relations: [
          { 'target-type': 'url', url: { resource: 'https://www.tiktok.com/@bestie' } },
          { 'target-type': 'url', url: { resource: 'https://www.instagram.com/autre' } },
        ],
      },
    })

    const result = await refreshDiscographies(fakeDb(tables), { read })

    expect(result.error).toBeNull()
    expect(tables.groups[0]).toMatchObject({
      mbid: 'seoul',
      // Un lien nouveau s'ajoute, un lien choisi reste.
      links: {
        instagram: 'https://www.instagram.com/bestie',
        tiktok: 'https://www.tiktok.com/@bestie',
      },
    })
    expect(tables.discs.map((d) => d.title)).toEqual(['Hot Baby'])
  })

  // Quarante-quatre artistes sans un seul lien Spotify, le 2026-12-29 : leur fiche porte un autre
  // nom, arrive loin derrière un homonyme célèbre, ou n'avait aucun clip chez nous pour preuve.
  it('WayV s’appelle « 威神V » chez eux, et Minnie passe après Memphis Minnie', async () => {
    const find = async (over: Row, album: Row, artists: object[]) => {
      const tables: Record<string, Row[]> = {
        groups: [group({ links: {}, ...over })],
        apple_albums: [{ group_id: 'g', ...album }],
        events: [],
        discs: [],
      }
      const read = answers({
        '/artist?query': { artists },
        '/release?artist=la-bonne': {
          releases: [edition(['d', String(album.title), 'EP', String(album.released_on)], 'XW')],
          'release-count': 1,
        },
        '/release?artist=': { releases: [{ title: 'Me and My Chauffeur Blues' }] },
        '/artist/la-bonne': { relations: [] },
      })
      const { error } = await refreshDiscographies(fakeDb(tables), { read })
      expect(error).toBeNull()
      return { mbid: tables.groups[0].mbid, asked: decodeURIComponent(read.mock.calls[0][0]) }
    }

    const wayv = await find(
      { name: 'WayV', name_aliases: ['웨이션브이'] },
      { title: 'Give Me That', released_on: '2024-06-03' },
      [{ id: 'la-bonne', name: '威神V', score: 60, country: 'CN', aliases: [{ name: 'WayV' }] }],
    )
    expect(wayv.mbid).toBe('la-bonne')
    expect(wayv.asked).toContain('alias:"WayV" OR artist:"웨이션브이"')

    const minnie = await find(
      { name: 'Minnie', name_aliases: null },
      { title: 'HER', released_on: '2025-01-21' },
      [
        { id: 'memphis', name: 'Memphis Minnie', score: 100, country: 'US' },
        { id: 'inconnue', name: 'Minnie', score: 80 },
        { id: 'la-bonne', name: 'MINNIE', score: 83, country: 'KR' },
      ],
    )
    expect(minnie.mbid).toBe('la-bonne')
  })

  // Aucun de nos clips ne porte le titre de leur seul disque (2026-12-30).
  it('NAZE et YUHZ se retrouvent par leur compte Instagram, pas par un compte partagé', async () => {
    const at = (user: string) => `https://www.instagram.com/${user}`
    const tables: Record<string, Row[]> = {
      groups: [
        group({ id: 'naze', name: 'NAZE', links: { instagram: at('naze_official') } }),
        group({ id: 'duo', name: 'Duo', links: { instagram: at('label') } }),
      ],
      events: [],
      apple_albums: [],
      discs: [],
    }
    const read = answers({
      '/url': {
        urls: [
          { resource: at('naze_official/'), relations: [{ artist: { id: 'mb-naze' } }] },
          {
            resource: at('label/'),
            relations: [{ artist: { id: 'un' } }, { artist: { id: 'deux' } }],
          },
        ],
      },
      '/artist/mb-naze': { relations: [] },
      '/release?artist=mb-naze': {
        releases: [edition(['ep', 'NAZE', 'EP', '2026-05-04'], 'XW')],
        'release-count': 1,
      },
    })
    const result = await refreshDiscographies(fakeDb(tables), { read })
    expect(result).toMatchObject({ added: ['NAZE : NAZE'], unknown: ['Duo'], error: null })
    expect(tables.groups.map(({ mbid }) => mbid)).toEqual(['mb-naze', null])
  })

  it('« 범 (BEOM) » est le « BEOM » d’Apple Music', () => {
    const songs = [{ title: 'BEOM', day: '2026-05-06' }]
    expect(isSameArtist(songs, [{ title: '범 (BEOM)', date: '2026-05-06' }])).toBe(true)
    expect(isSameArtist(songs, [{ title: '범 (TIGER)', date: '2026-05-06' }])).toBe(false)
  })

  // Vrai cas : le lien Spotify d'A.C.E menait à ACE, un duo japonais, sa pochette pour image.
  it('un lien Spotify vers un homonyme étranger ne donne pas ses disques', async () => {
    const tables: Record<string, Row[]> = {
      groups: [
        group({
          name: 'A.C.E',
          links: { spotify: 'https://open.spotify.com/artist/7apzTVSR1R8TEx0YQL3qS6' },
        }),
      ],
      events: [
        {
          group_id: 'g',
          type: 'mv',
          hidden: false,
          title: "에이스(A.C.E) - 'PINATA' M/V",
          start_at: '2024-11-20T09:00:00Z',
        },
      ],
      discs: [],
    }
    const read = answers({
      '/url': {
        resource: 'https://open.spotify.com/artist/7apzTVSR1R8TEx0YQL3qS6',
        relations: [{ artist: { id: 'tokyo', country: 'JP' } }],
      },
      '/release?artist=tokyo': { releases: [{ title: 'GOOD MISTAKES', date: '2018-07-25' }] },
      '/artist?query': { artists: [{ id: 'seoul', name: 'A.C.E', score: 100, country: 'KR' }] },
      '/release?artist=seoul': {
        releases: [edition(['pin', 'PINATA', 'EP', '2024-11-20'], 'XW', XLOV[2].relations)],
        'release-count': 1,
      },
      '/artist/seoul': { relations: [] },
    })

    const result = await refreshDiscographies(fakeDb(tables), { read })

    expect(result).toMatchObject({ doubtful: ['A.C.E'], unknown: [], error: null })
    expect(tables.groups[0].mbid).toBe('seoul')
    expect(tables.discs.map((d) => d.title)).toEqual(['PINATA'])
  })

  it('KATSEYE n’est pas coréenne : ses disques suffisent', async () => {
    const tables: Record<string, Row[]> = {
      groups: [group({ name: 'KATSEYE' })],
      events: [
        {
          group_id: 'g',
          type: 'release',
          hidden: false,
          title: 'SIS (Soft Is Strong)',
          start_at: '2024-08-15T15:00:00Z',
        },
      ],
      discs: [],
    }
    const read = answers({
      '/url': {
        resource: 'https://open.spotify.com/artist/2b8aDRZFgUGWiUGchpWsyC',
        relations: [{ artist: { id: 'la', country: 'US' } }],
      },
      '/release?artist=la': {
        releases: [
          edition(['sis', 'SIS (Soft Is Strong)', 'EP', '2024-08-16'], 'XW', XLOV[2].relations),
        ],
        'release-count': 1,
      },
    })
    const result = await refreshDiscographies(fakeDb(tables), { read })
    expect(result.doubtful).toEqual([])
    expect(tables.groups[0].mbid).toBe('la')
  })

  it('la fiche d’un groupe mène à ses sous-unités, lues au passage suivant', async () => {
    const tables: Record<string, Row[]> = {
      groups: [
        group({ id: 'zb1', name: 'ZEROBASEONE', mbid: 'mb-zb1', name_aliases: ['제로베이스원'] }),
        group({
          id: 'emp',
          name: 'ZEROBASEONE EMP',
          name_aliases: [],
          links: {},
          part_of: 'zb1',
          image_url: null,
        }),
        // « Moon » est aussi une chanteuse : sans fiche qui y mène, rien n'est cherché.
        group({ id: 'moon', name: 'Moon', name_aliases: [], links: {}, part_of: 'triples' }),
      ],
      discs: [],
    }
    const read = answers({
      '/release?artist=': { releases: XLOV, 'release-count': XLOV.length },
      '/artist/mb-zb1?inc=artist-rels': {
        relations: [
          { type: 'member of band', direction: 'backward', artist: { id: 'x', name: 'EMP' } },
          {
            type: 'subgroup',
            direction: 'backward',
            artist: { id: 'mb-emp', name: 'EMP', 'sort-name': 'EMP' },
          },
        ],
      },
      '/artist/mb-emp?inc=url-rels+aliases': {
        aliases: [{ name: 'EMP' }, { name: '제베원 EMP' }, { name: 'ゼベワン' }],
        relations: [
          {
            'target-type': 'url',
            url: { resource: 'https://music.apple.com/us/artist/1900000000' },
          },
        ],
      },
    })

    const first = await refreshDiscographies(fakeDb(tables), { read })
    expect(first).toMatchObject({
      read: 1,
      linked: ['ZEROBASEONE EMP : mbid, apple_music'],
      error: null,
    })
    expect(tables.groups[1]).toMatchObject({
      mbid: 'mb-emp',
      links: { apple_music: 'https://music.apple.com/us/artist/1900000000' },
      name_aliases: ['EMP', '제베원 EMP'],
    })

    expect(await refreshDiscographies(fakeDb(tables), { read })).toMatchObject({ read: 1 })
    expect(new Set(tables.discs.map(({ group_id }) => group_id))).toEqual(new Set(['zb1', 'emp']))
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
