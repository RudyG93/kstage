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

/** Ce que répond Apple : les numéros en vente. */
const inStore = (...onSale: number[]) =>
  vi.stubGlobal('fetch', async (url: string) => {
    const asked = new URL(url).searchParams.get('id')!.split(',').map(Number)
    const results = asked
      .filter((id) => onSale.includes(id))
      .map((collectionId) => ({ collectionId }))
    return Response.json({ results })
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
    inStore(1)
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
  it('page Apple Music morte, page Spotify inconnue, artiste vide', async () => {
    inStore(2)
    expect(
      await check(['EXO', 'IU', 'KATSEYE'], {
        apple_albums: [
          album('EXO', 1, 'EXIST', '2023-07-10'),
          album('IU', 2, 'LILAC', '2021-03-25'),
        ],
        discs: [page('IU', 'LILAC', '2021-03-25', 'q')],
      }),
    ).toEqual({
      wrong_disc_links: ['EXO : EXIST'],
      discs_listed_twice: [],
      discs_without_spotify: ['EXO : 1 sur 1'],
      artists_without_discs: ['KATSEYE'],
    })
  })
})
