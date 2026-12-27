import { describe, expect, it, vi } from 'vitest'
import { fakeDb, type Row } from '../../../tests/helpers/fake-db'
import { albumsByArtist, refreshAppleAlbums, type Lookup } from './apple-albums'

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

    const result = await refreshAppleAlbums(fakeDb(tables), { find, today })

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
    const result = await refreshAppleAlbums(fakeDb(tables), { find, today })
    expect(result.linked).toEqual([])
    expect(tables.groups[0].links).toEqual({})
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
    const result = await refreshAppleAlbums(fakeDb(tables), { find, today })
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
    const result = await refreshAppleAlbums(fakeDb(tables), { find, today })
    expect(result.mismatched).toEqual(['WEi ≠ "Weird Al" Yankovic'])
    expect(tables.apple_albums).toEqual([kept])
  })
})
