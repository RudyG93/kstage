import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeDb, type Row } from '../../../../tests/helpers/fake-db'
import type { HealthContext } from './context'
import { discographies } from './discs'

const album = (group_id: string, album_id: number, title: string, released_on: string): Row => ({
  group_id,
  album_id,
  title,
  kind: 'album',
  released_on,
  stores: ['jp'],
})
const page = (group_id: string, title: string, released_on: string, spotify_id: string): Row => ({
  group_id,
  mbid: spotify_id,
  title,
  kind: 'album',
  released_on,
  spotify_id,
  apple_music_id: null,
})

/** Ce que répondent Apple (les numéros en vente) et Spotify (le titre de chaque page). */
const world = (onSale: number[], pages: Record<string, string>) =>
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('itunes.apple.com')) {
      const asked = new URL(url).searchParams.get('id')!.split(',').map(Number)
      const results = asked
        .filter((id) => onSale.includes(id))
        .map((collectionId) => ({ collectionId }))
      return Response.json({ results })
    }
    const id = decodeURIComponent(url).split('/album/')[1]
    return pages[id] ? Response.json({ title: pages[id] }) : new Response('', { status: 404 })
  })

const check = async (names: string[], tables: Record<string, Row[]>) => {
  const groups = names.map((name) => ({ id: name, name, part_of: null, debut_date: null }))
  const report = await discographies({
    supabase: fakeDb(tables),
    now: new Date('2026-12-27T12:00:00Z'),
    groups,
  } as unknown as HealthContext)
  return Object.fromEntries(report.map(({ id, sample }) => [id, sample]))
}

afterEach(() => vi.unstubAllGlobals())

describe('le contrôle quotidien des discographies', () => {
  it('tout va bien : rien à dire', async () => {
    world([1], { p: 'EXIST - The 7th Album' })
    expect(
      await check(['EXO'], {
        apple_albums: [album('EXO', 1, 'EXIST', '2023-07-10')],
        discs: [page('EXO', 'EXIST', '2023-07-10', 'p')],
      }),
    ).toEqual({
      wrong_disc_links: [],
      discs_listed_twice: [],
      discs_without_spotify: [],
      artists_without_discs: [],
    })
  })

  // Les défauts que Rudy a trouvés à la main le 27/12/2026.
  it('page Apple Music morte, page Spotify morte, artiste vide', async () => {
    world([2], {})
    expect(
      await check(['EXO', 'IU', 'KATSEYE'], {
        apple_albums: [
          album('EXO', 1, 'EXIST', '2023-07-10'),
          album('IU', 2, 'LILAC', '2021-03-25'),
        ],
        discs: [page('IU', 'LILAC', '2021-03-25', 'gone')],
      }),
    ).toEqual({
      wrong_disc_links: expect.arrayContaining([
        'EXO : EXIST — page Apple Music disparue',
        'IU : LILAC — page Spotify disparue',
      ]),
      discs_listed_twice: [],
      discs_without_spotify: ['EXO : 1 sur 1'],
      artists_without_discs: ['KATSEYE'],
    })
  })

  it('un lien Spotify qui ouvre un autre de ses disques', async () => {
    world([1, 2], { p: "The 1st Album 'XOXO' (Repackage)", q: "The 1st Album 'XOXO' (Repackage)" })
    const found = await check(['EXO'], {
      apple_albums: [
        album('EXO', 1, 'XOXO', '2013-06-03'),
        album('EXO', 2, 'XOXO (Repackage)', '2013-08-05'),
      ],
      discs: [
        page('EXO', 'XOXO', '2013-06-03', 'p'),
        page('EXO', 'XOXO (Repackage)', '2013-08-05', 'q'),
      ],
    })
    // Un disque sur deux est tiré au sort : seul le premier est faux.
    for (const line of found.wrong_disc_links) {
      expect(line).toBe('EXO : XOXO — Spotify ouvre « XOXO (Repackage) »')
    }
  })
})
