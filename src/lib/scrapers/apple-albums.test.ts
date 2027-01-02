import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeDb, type Row } from '../../../tests/helpers/fake-db'
import { albumsByArtist, refreshAppleAlbums, type Lookup, type Search } from './apple-albums'

const artist = (artistId: number, artistName: string) => ({
  wrapperType: 'artist',
  artistId,
  artistName,
})
const disc = (
  collectionId: number,
  collectionName: string,
  artistName: string,
  artistId = 1,
  releaseDate = '2026-05-18T07:00:00Z',
) => ({
  wrapperType: 'collection',
  collectionId,
  collectionName,
  artistName,
  artistId,
  releaseDate,
})

describe('albumsByArtist', () => {
  it('un invité ne signe pas le disque', () => {
    const byArtist = albumsByArtist([
      artist(409076743, 'IU'),
      disc(1, 'SoulMate (feat. IU) - Single', 'ZICO', 9),
    ])
    expect(byArtist.get(409076743)).toEqual([])
  })

  it('range un duo chez l’artiste qui précède, pas chez un inconnu', () => {
    // Vraie réponse : EXO-K a son propre numéro, mais vient sous EXO.
    const byArtist = albumsByArtist([
      artist(657630070, 'EXO'),
      disc(1, 'EXIST - The 7th Album', 'EXO', 657630070),
      disc(2, "The 2nd Mini Album 'Overdose' - EP", 'EXO-K', 555),
      disc(3, 'Dancing King - Single', 'Yu Jae Seok & EXO', 777),
      artist(1540251304, 'aespa'),
      disc(4, 'LEMONADE (Zedd Remix) - Single', 'aespa', 1540251304),
    ])
    expect(byArtist.get(657630070)?.map((a) => a.title)).toEqual(['EXIST', 'Overdose'])
    expect(byArtist.get(1540251304)).toEqual([])
  })
})

describe('refreshAppleAlbums', () => {
  afterEach(() => vi.restoreAllMocks())
  const noSearch: Search = async () => []
  const group = (over: Row): Row => ({
    image_url: 'x',
    part_of: null,
    name_aliases: [],
    links: {},
    ...over,
  })
  const today = '2026-12-27'

  it('trouve la page d’ALPHA DRIVE ONE par un disque déjà reconnu, puis lit tout', async () => {
    const tables: Record<string, Row[]> = {
      groups: [
        group({
          id: 'ado',
          name: 'ALPHA DRIVE ONE',
          links: { instagram: 'https://www.instagram.com/ald1.official' },
        }),
      ],
      events: [
        {
          group_id: 'ado',
          type: 'release',
          hidden: false,
          apple_music_id: null,
          apple_music_world_id: 6823476236,
        },
      ],
      apple_albums: [{ group_id: 'ado', album_id: 999, title: 'Retiré de la vente' }],
    }
    const find = vi.fn<Lookup>(async (_ids, store, albums) => {
      if (!albums) return [disc(6823476236, 'Talk to me - Single', 'ALPHA DRIVE ONE', 1856090527)]
      const own = store === 'jp' ? 6825167329 : 6823476236
      return [
        artist(1856090527, 'ALPHA DRIVE ONE'),
        disc(own, 'Talk to me - Single', 'ALPHA DRIVE ONE', 1856090527),
        disc(77, 'Bientôt - EP', 'ALPHA DRIVE ONE', 1856090527, '2027-02-01T08:00:00Z'),
      ]
    })

    const result = await refreshAppleAlbums(fakeDb(tables), { find, search: noSearch, today })

    expect(result).toMatchObject({
      read: 1,
      added: 2,
      removed: 1,
      linked: ['ALPHA DRIVE ONE'],
      error: null,
    })
    expect(tables.groups[0].links).toEqual({
      instagram: 'https://www.instagram.com/ald1.official',
      apple_music: 'https://music.apple.com/us/artist/1856090527',
    })
    // Chaque numéro n'est rangé qu'avec les boutiques où il existe ; rien d'annoncé.
    expect(tables.apple_albums.map((a) => [a.album_id, a.stores])).toEqual([
      [6823476236, ['us', 'kr', 'id']],
      [6825167329, ['jp']],
    ])
  })

  // A.C.E, KATSEYE… 136 artistes n'avaient aucune page le 27/12/2026.
  it('cherche par le nom, et ne garde que la page qui a sorti nos clips', async () => {
    const tables: Record<string, Row[]> = {
      groups: [group({ id: 'day6', name: 'DAY6', links: {} })],
      events: [
        {
          group_id: 'day6',
          type: 'mv',
          hidden: false,
          title: '[MV] DAY6 “Welcome to the Show”',
          start_at: '2024-03-18T09:00:00Z',
        },
      ],
    }
    const search = vi.fn<Search>(async () => [
      artist(1, 'DAY6'),
      artist(2, 'Day 6 Band'),
      artist(3, 'Day6 (데이식스)'),
    ])
    const find: Lookup = async (ids) =>
      [
        [artist(1, 'DAY6'), disc(10, 'Six Days', 'DAY6', 1, '2009-05-01T07:00:00Z')],
        [
          artist(3, 'Day6'),
          disc(30, 'Welcome to the Show - Single', 'Day6', 3, '2024-03-18T07:00:00Z'),
        ],
      ]
        .filter(([page]) => ids.includes(page.artistId))
        .flat()

    const result = await refreshAppleAlbums(fakeDb(tables), { find, search, today })

    expect(result.linked).toEqual(['DAY6'])
    expect(tables.groups[0].links).toEqual({ apple_music: 'https://music.apple.com/us/artist/3' })
    expect(tables.apple_albums.map((a) => a.title)).toEqual(['Welcome to the Show'])
  })

  it('les disques d’une sous-unité sont sur sa page à elle, avec les clips de son groupe pour preuve', async () => {
    const tables: Record<string, Row[]> = {
      groups: [
        group({
          id: 'as',
          name: 'After School',
          links: { apple_music: 'https://music.apple.com/us/artist/1' },
        }),
        group({ id: 'oc', name: 'Orange Caramel', part_of: 'as' }),
      ],
      events: [
        {
          group_id: 'as',
          type: 'mv',
          hidden: false,
          title: '[MV] Orange Caramel(오렌지캬라멜) _ Catallena(까탈레나)',
          start_at: '2014-03-12T09:00:00Z',
        },
      ],
    }
    const pages = [
      [artist(1, 'After School'), disc(10, 'First Love - EP', 'After School', 1)],
      [
        artist(2, 'ORANGE CARAMEL'),
        disc(20, 'Catallena - Single', 'ORANGE CARAMEL', 2, '2014-03-12T07:00:00Z'),
      ],
    ]
    const find: Lookup = async (ids) => pages.filter(([page]) => ids.includes(page.artistId)).flat()
    const search = vi.fn<Search>(async () => [artist(2, 'ORANGE CARAMEL')])

    const result = await refreshAppleAlbums(fakeDb(tables), { find, search, today })

    expect(search.mock.calls).toEqual([['Orange Caramel']])
    expect(result).toMatchObject({ linked: ['Orange Caramel'], mismatched: [], error: null })
    expect(tables.apple_albums.map(({ group_id, title }) => [group_id, title])).toEqual([
      ['as', 'First Love'],
      ['oc', 'Catallena'],
    ])
  })

  it('sans clip à comparer, ou sans preuve, il ne devine pas', async () => {
    const tables: Record<string, Row[]> = {
      groups: [group({ id: 'k', name: 'Kevin' }), group({ id: 'n', name: 'NOMAD' })],
      events: [
        {
          group_id: 'n',
          type: 'mv',
          hidden: false,
          title: 'NOMAD - No Pressure',
          start_at: '2024-02-28T09:00:00Z',
        },
      ],
    }
    const search = vi.fn<Search>(async () => [artist(9, 'Nomad')])
    const find: Lookup = async () => [
      artist(9, 'Nomad'),
      disc(1, 'No Pressure - Single', 'Nomad', 9, '2014-02-28T07:00:00Z'),
    ]
    const result = await refreshAppleAlbums(fakeDb(tables), { find, search, today })
    expect(search.mock.calls).toEqual([['NOMAD']])
    expect(result.linked).toEqual([])
  })

  it('une édition spéciale compte si l’original n’est nulle part', async () => {
    const tables: Record<string, Row[]> = {
      groups: [
        group({
          id: 'aespa',
          name: 'aespa',
          links: { apple_music: 'https://music.apple.com/us/artist/1' },
        }),
      ],
    }
    const find: Lookup = async (_ids, store) => [
      artist(1, 'aespa'),
      disc(1, 'Girls - The 2nd Mini Album (Apple Music Edition)', 'aespa'),
      disc(2, 'LEMONADE - The 2nd Album (KARINA Special Ver.)', 'aespa'),
      // L'original n'est en vente qu'au Japon : il compte quand même.
      ...(store === 'jp' ? [disc(3, 'LEMONADE - The 2nd Album', 'aespa')] : []),
    ]
    await refreshAppleAlbums(fakeDb(tables), { find, search: noSearch, today })
    expect(tables.apple_albums.map((a) => a.title)).toEqual(['Girls', 'LEMONADE'])
    expect(tables.apple_albums[0]).not.toHaveProperty('original')
  })

  it('la page d’un homonyme : signalée, pas rangée', async () => {
    const link = (id: number) => ({ apple_music: `https://music.apple.com/us/artist/${id}` })
    const tables: Record<string, Row[]> = {
      groups: [
        group({ id: 'ace', name: 'A.C.E', debut_date: '2017-05-23', links: link(1) }),
        group({ id: 'ptg', name: 'PENTAGON', debut_date: '2016-10-10', links: link(2) }),
      ],
    }
    const find: Lookup = async () => [
      artist(1, 'A.C.E'),
      disc(1, 'Good Mistakes +', 'A.C.E', 1, '2011-10-10T07:00:00Z'),
      artist(2, 'PENTAGON'),
      disc(2, 'PENTAGON - EP', 'PENTAGON', 2, '2016-10-10T07:00:00Z'),
      disc(3, 'DAISY - Single', 'PENTAGON', 2, '2020-10-12T07:00:00Z'),
      disc(4, 'Pentagon', 'Pentagon', 2, '2002-12-23T08:00:00Z'),
    ]
    const result = await refreshAppleAlbums(fakeDb(tables), { find, search: noSearch, today })
    expect(result.mismatched).toEqual(['A.C.E : page d’un homonyme'])
    expect(tables.apple_albums.map((a) => [a.group_id, a.album_id])).toEqual([
      ['ptg', 2],
      ['ptg', 3],
    ])
  })

  it('ne prend pas la page d’un duo pour celle de l’artiste', async () => {
    const tables: Record<string, Row[]> = {
      groups: [group({ id: 'solar', name: 'Solar' })],
      events: [
        {
          group_id: 'solar',
          type: 'release',
          hidden: false,
          apple_music_id: null,
          apple_music_world_id: 5,
        },
      ],
    }
    const find: Lookup = async () => [disc(5, 'A Song from the Past - Single', 'Solar & Kassy', 42)]
    const result = await refreshAppleAlbums(fakeDb(tables), { find, search: noSearch, today })
    expect(result.linked).toEqual([])
    expect(tables.groups[0].links).toEqual({})
  })

  // 576 artistes le 2027-01-02, et du temps pour 450 : toujours les mêmes, dans l'ordre de la base.
  it('quand le temps manque, ce ne sont pas toujours les mêmes qui attendent', async () => {
    const ids = Array.from({ length: 450 }, (_, i) => i + 1)
    const groups = ids.map((id) =>
      group({
        id: `g${id}`,
        name: `Groupe ${id}`,
        links: { apple_music: `https://music.apple.com/us/artist/${id}` },
      }),
    )
    const seen = new Set<number>()
    // Une horloge à nous : chaque boutique prend une minute, et un lot tout le temps du passage.
    let now = 0
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    const find: Lookup = async (asked) => {
      for (const id of asked) seen.add(id)
      now += 60_000
      return asked.flatMap((id) => [
        artist(id, `Groupe ${id}`),
        disc(id, 'Un disque', `Groupe ${id}`, id),
      ])
    }
    for (let day = 1; day <= 10; day++) {
      const today = `2027-01-${String(day).padStart(2, '0')}`
      const tables = { groups, apple_albums: [] }
      const result = await refreshAppleAlbums(fakeDb(tables), { find, search: noSearch, today })
      expect(result).toMatchObject({ read: 100, error: 'Temps écoulé : 100 artistes lus sur 450' })
    }
    expect(seen.size).toBe(450)
  })

  it('une boutique muette arrête le passage au lieu d’effacer ses numéros', async () => {
    const kept = { group_id: 'exo', album_id: 7, title: 'EXIST', stores: ['jp'] }
    const tables: Record<string, Row[]> = {
      groups: [
        group({
          id: 'exo',
          name: 'EXO',
          links: { apple_music: 'https://music.apple.com/us/artist/exo/1' },
        }),
      ],
      apple_albums: [kept],
    }
    const find: Lookup = async (_ids, store) =>
      store === 'jp' ? [] : [artist(1, 'EXO'), disc(8, 'EXIST - The 7th Album', 'EXO')]
    const result = await refreshAppleAlbums(fakeDb(tables), { find, search: noSearch, today })
    expect(result.error).toBe('Apple Music ne répond rien pour « jp »')
    expect(tables.apple_albums).toEqual([kept])
  })

  it('n’écrit rien si la page porte un autre nom, et n’efface rien sur une réponse vide', async () => {
    const link = (id: number) => ({ apple_music: `https://music.apple.com/gb/artist/${id}` })
    const kept = { group_id: 'exo', album_id: 1, title: 'EXIST' }
    const tables: Record<string, Row[]> = {
      groups: [
        group({ id: 'exo', name: 'EXO', links: link(1) }),
        group({ id: 'wei', name: 'WEi', links: link(2) }),
      ],
      apple_albums: [kept],
    }
    const find: Lookup = async () => [
      artist(1, 'EXO'),
      artist(2, '"Weird Al" Yankovic'),
      disc(9, 'Bad Hair Day', '"Weird Al" Yankovic', 2),
    ]
    const result = await refreshAppleAlbums(fakeDb(tables), { find, search: noSearch, today })
    expect(result.mismatched).toEqual(['WEi ≠ "Weird Al" Yankovic'])
    expect(tables.apple_albums).toEqual([kept])
  })
})
