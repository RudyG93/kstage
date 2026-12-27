import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeDb, type Row } from '../../../tests/helpers/fake-db'
import {
  parseAlbum,
  refreshSpotifyPages,
  spotifyReader,
  SpotifyStop,
  type SpotifyRead,
} from './spotify-pages'

const today = '2026-12-27'
const id = (letter: string) => letter.repeat(22)

const onSpotify = (
  letter: string,
  name: string,
  release_date: string,
  { type = 'album', tracks = 10, artist = ['a', 'aespa'] as [string, string] } = {},
) => ({
  id: id(letter),
  name,
  release_date,
  album_type: type,
  total_tracks: tracks,
  artists: [{ id: id(artist[0]), name: artist[1] }],
})
const atApple = (
  group_id: string,
  album_id: number,
  title: string,
  released_on: string,
  kind = 'album',
): Row => ({
  group_id,
  album_id,
  title,
  kind,
  released_on,
  stores: ['us', 'jp'],
  spotify_id: null,
})
const group = (key: string, name: string, over: Row = {}): Row => ({
  id: key,
  name,
  name_aliases: [],
  image_url: 'x',
  part_of: null,
  links: { spotify: `https://open.spotify.com/artist/${id(key)}` },
  spotify_checked_at: null,
  ...over,
})
const pagesOf = (rows: Row[]) => Object.fromEntries(rows.map((r) => [r.title, r.spotify_id]))

describe('parseAlbum', () => {
  it('nettoie le titre, et reconnaît un EP rangé en « single »', () => {
    expect(
      parseAlbum(
        onSpotify('w', 'Whiplash - The 5th Mini Album', '2024-10-21', {
          type: 'single',
          tracks: 6,
        }),
      ),
    ).toMatchObject({ title: 'Whiplash', kind: 'album', released_on: '2024-10-21' })
    expect(
      parseAlbum(onSpotify('d', 'Dirty Work', '2025-06-27', { type: 'single', tracks: 1 })),
    ).toMatchObject({ kind: 'single' })
  })

  it('écarte les déclinaisons et les réponses abîmées', () => {
    expect(parseAlbum(onSpotify('r', 'LEMONADE (Zedd Remix)', '2026-06-12'))).toBeNull()
    expect(parseAlbum({ id: 'court', name: 'X', release_date: '2026-01-01' })).toBeNull()
    expect(parseAlbum(null)).toBeNull()
  })
})

describe('refreshSpotifyPages', () => {
  // Rudy, 27/12/2026 : « il n'y a pas l'album Lemonade Spotify ».
  it('relie chaque disque à sa page, sur toutes les pages de la réponse', async () => {
    const tables: Record<string, Row[]> = {
      groups: [group('a', 'aespa')],
      apple_albums: [
        atApple('a', 1, 'LEMONADE', '2026-05-29'),
        atApple('a', 2, 'Whiplash', '2024-10-21', 'ep'),
        atApple('a', 3, 'Introuvable', '2020-01-01'),
      ],
    }
    const read = vi.fn<SpotifyRead>(async (path) =>
      path.includes('offset=0')
        ? {
            items: [
              onSpotify('r', 'LEMONADE (Zedd Remix)', '2026-06-12', { type: 'single', tracks: 1 }),
              onSpotify('l', 'LEMONADE - The 2nd Album', '2026-05-29'),
            ],
            next: 'encore',
          }
        : {
            items: [
              onSpotify('w', 'Whiplash - The 5th Mini Album', '2024-10-21', {
                type: 'single',
                tracks: 6,
              }),
            ],
            next: null,
          },
    )

    const result = await refreshSpotifyPages(fakeDb(tables), read, { today })

    expect(result).toMatchObject({ read: 1, requests: 2, pages: 2, quota: null, error: null })
    expect(pagesOf(tables.apple_albums)).toEqual({
      LEMONADE: id('l'),
      Whiplash: id('w'),
      Introuvable: null,
    })
    expect(tables.groups[0].spotify_checked_at).toBeTruthy()
  })

  it('de deux éditions, garde celle du jour ; la réédition garde la sienne', async () => {
    const tables: Record<string, Row[]> = {
      groups: [group('e', 'EXO')],
      apple_albums: [
        atApple('e', 1, 'XOXO', '2013-06-03'),
        atApple('e', 2, 'XOXO (Repackage)', '2013-08-05'),
      ],
    }
    const read: SpotifyRead = async () => ({
      items: [
        onSpotify('x', 'XOXO', '2019-01-01'),
        onSpotify('y', "The 1st Album 'XOXO'", '2013-06-03'),
        onSpotify('z', "The 1st Album 'XOXO' (Repackage)", '2013-08-05'),
      ],
      next: null,
    })
    await refreshSpotifyPages(fakeDb(tables), read, { today })
    expect(pagesOf(tables.apple_albums)).toEqual({ XOXO: id('y'), 'XOXO (Repackage)': id('z') })
  })

  // RESCENE n'avait aucun lien Spotify, ni ses réseaux ni ses disques.
  it('trouve l’artiste par un de ses disques, jamais par son seul nom', async () => {
    const tables: Record<string, Row[]> = {
      groups: [
        group('r', 'RESCENE', { links: { instagram: 'x' } }),
        group('w', 'WEi', { links: {} }),
      ],
      apple_albums: [
        atApple('r', 1, 'SCENEDROME', '2024-08-27', 'ep'),
        atApple('w', 2, 'Gift For You', '2020-12-01', 'single'),
      ],
    }
    const read = vi.fn<SpotifyRead>(async (path) => {
      if (path.startsWith('/artists/'))
        return { items: [onSpotify('s', 'SCENEDROME', '2024-08-27')], next: null }
      return {
        albums: {
          items: path.includes('RESCENE')
            ? [
                onSpotify('1', 'SCENEDROME', '2024-08-27', { artist: ['k', 'Karaoke Stars'] }),
                onSpotify('2', 'SCENEDROME', '2024-08-27', { artist: ['q', 'RESCENE (리센느)'] }),
              ]
            : [onSpotify('3', 'Gift For You', '2009-12-01', { artist: ['y', 'Wei'] })],
        },
      }
    })

    const result = await refreshSpotifyPages(fakeDb(tables), read, { today })

    expect(result).toMatchObject({ linked: ['RESCENE'], unknown: ['WEi'] })
    expect(tables.groups[0].links).toEqual({
      instagram: 'x',
      spotify: `https://open.spotify.com/artist/${id('q')}`,
    })
    expect(tables.groups[1].links).toEqual({})
    // Introuvable aujourd'hui : on n'y revient pas demain matin.
    expect(tables.groups[1].spotify_checked_at).toBeTruthy()
  })

  it('une nouveauté sans page passe devant, puis les jamais lus ; le reste attend trente jours', async () => {
    const seen = (day: string) => ({ spotify_checked_at: `${day}T08:00:00Z` })
    const tables: Record<string, Row[]> = {
      groups: [
        group('n', 'Jamais lu'),
        group('o', 'Ancien', seen('2026-11-01')),
        group('h', 'Lu hier', seen('2026-12-26')),
        group('s', 'Vient de sortir', seen('2026-12-26')),
        group('v', 'Sans disque'),
      ],
      apple_albums: [
        atApple('n', 1, 'Un', '2024-01-01'),
        atApple('o', 2, 'Deux', '2024-01-01'),
        atApple('h', 3, 'Trois', '2024-01-01'),
        atApple('s', 4, 'Quatre', '2026-12-26'),
      ],
    }
    const asked: string[] = []
    const read: SpotifyRead = async (path) => {
      asked.push(/artists\/(\w)/.exec(path)![1])
      return { items: [], next: null }
    }
    await refreshSpotifyPages(fakeDb(tables), read, { today })
    expect(asked).toEqual(['s', 'n', 'o'])
  })

  it('quota atteint : on garde ce qui est fait, et ce n’est pas une panne', async () => {
    const tables: Record<string, Row[]> = {
      groups: [group('a', 'aespa'), group('b', 'Billlie')],
      apple_albums: [
        atApple('a', 1, 'LEMONADE', '2026-05-29'),
        { ...atApple('b', 2, 'the Billage', '2021-11-10'), spotify_id: id('k') },
      ],
    }
    const read: SpotifyRead = async (path) => {
      if (path.includes(id('b'))) throw new SpotifyStop('quota', 45_635)
      return { items: [onSpotify('l', 'LEMONADE', '2026-05-29')], next: null }
    }
    const result = await refreshSpotifyPages(fakeDb(tables), read, { today })
    expect(result).toMatchObject({ read: 1, pages: 1, quota: 45_635, error: null })
    expect(pagesOf(tables.apple_albums)).toEqual({ LEMONADE: id('l'), 'the Billage': id('k') })
    expect(tables.groups[1].spotify_checked_at).toBeNull()
  })

  it('une réponse vide n’efface pas les pages connues ; une page retirée, si', async () => {
    const run = async (items: unknown[]) => {
      const tables: Record<string, Row[]> = {
        groups: [group('a', 'aespa')],
        apple_albums: [{ ...atApple('a', 1, 'LEMONADE', '2026-05-29'), spotify_id: id('l') }],
      }
      await refreshSpotifyPages(fakeDb(tables), async () => ({ items, next: null }), { today })
      return tables.apple_albums[0].spotify_id
    }
    expect(await run([])).toBe(id('l'))
    expect(await run([onSpotify('w', 'Whiplash', '2024-10-21')])).toBeNull()
  })
})

describe('spotifyReader', () => {
  afterEach(() => vi.unstubAllGlobals())
  const answer = (...responses: Response[]) => {
    const fetcher = vi.fn(async () => responses.shift()!)
    vi.stubGlobal('fetch', fetcher)
    return fetcher
  }
  const busy = (seconds: string) =>
    new Response('{}', { status: 429, headers: { 'retry-after': seconds } })

  it('trop vite : il attend et recommence ; quota du jour : il s’arrête aussitôt', async () => {
    const twice = answer(busy('1'), Response.json({ ok: true }))
    expect(await spotifyReader('t')('/x')).toEqual({ ok: true })
    expect(twice).toHaveBeenCalledTimes(2)

    const once = answer(busy('45635'))
    await expect(spotifyReader('t')('/x')).rejects.toMatchObject({ retryAfter: 45_635 })
    expect(once).toHaveBeenCalledTimes(1)
  })

  it('un accès refusé dit pourquoi', async () => {
    answer(new Response('Active premium subscription required', { status: 403 }))
    await expect(spotifyReader('t')('/x')).rejects.toMatchObject({
      message: expect.stringContaining('premium subscription'),
      retryAfter: null,
    })
  })
})
