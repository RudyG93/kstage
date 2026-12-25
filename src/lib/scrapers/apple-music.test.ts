import { describe, expect, it, vi } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { findAlbum, linkNewReleases, pickAlbum, type StoreAlbum } from './apple-music'

// Vraies sorties, vraies réponses d'Apple Music, relevées le 2026-12-25.
const album = (
  collectionId: number,
  collectionName: string,
  artistName: string,
  releaseDate: string,
): StoreAlbum => ({
  collectionId,
  collectionName,
  artistName,
  releaseDate: `${releaseDate}T07:00:00Z`,
})

const release = (title: string, groupName: string, start_at: string) => ({
  title,
  groupName,
  start_at,
})

const SHINEE = [
  album(1553748400, "Don't Call Me - The 7th Album", 'SHINee', '2021-02-22'),
  album(6771279129, 'Atmos - The 6th Mini Album - EP', 'SHINee', '2026-06-01'),
]

describe('pickAlbum', () => {
  it('reconnaît le disque sous le nom complet du magasin', () => {
    const atmos = release('SHINee 6th Mini Album – Atmos (2026)', 'SHINee', '2026-06-01T09:00:00Z')
    expect(pickAlbum(atmos, SHINEE)).toBe(6771279129)
  })

  it('refuse le bon nom à une autre date', () => {
    expect(pickAlbum(release('Atmos', 'SHINee', '2026-07-01T09:00:00Z'), SHINEE)).toBeNull()
  })

  it('accepte un artiste écrit en coréen, si le titre et le jour sont exacts', () => {
    const found = [album(6807672481, 'Afterglow - Single', '하슬', '2026-09-08')]
    const haseul = 'HaSeul (ARTMS) Digital Single – Afterglow (2026)'
    expect(pickAlbum(release(haseul, 'ARTMS', '2026-09-07T15:00:00Z'), found)).toBe(6807672481)
    expect(pickAlbum(release(haseul, 'ARTMS', '2026-09-10T15:00:00Z'), found)).toBeNull()
  })

  it('passe les parenthèses et les traductions', () => {
    const film = [
      album(1, 'Someone to Hold (from the Netflix Film "Steps") - Single', 'JENNIE', '2026-11-06'),
    ]
    const ost = 'JENNIE Single – Someone to Hold (Netflix Film “Steps” OST) (2026)'
    expect(pickAlbum(release(ost, 'Jennie', '2026-11-06T04:00:00Z'), film)).toBe(1)
    const yuqi = 'YUQI (i-dle) 2nd Mini Album – 二十七 (27) (2026)'
    const twentySeven = [album(2, '27 - EP', 'YUQI', '2026-10-08')]
    expect(pickAlbum(release(yuqi, 'Yuqi', '2026-10-08T04:00:00Z'), twentySeven)).toBe(2)
    const coward = [album(3, 'Coward - Single', 'PENTAGON', '2026-09-11')]
    const korean = 'PENTAGON 10th Anniversary Single – 겁쟁이 (2026)'
    expect(pickAlbum(release(korean, 'PENTAGON', '2026-09-11T09:00:00Z'), coward)).toBe(3)
    expect(pickAlbum(release(korean, 'PENTAGON', '2026-09-13T09:00:00Z'), coward)).toBeNull()
  })
})

describe('pickAlbum : le titre ne se ressemble pas', () => {
  const YUKI = release('Yuki no Hoshi', 'NEXZ', '2026-12-24T15:00:00Z')
  const nexz = album(6850542556, '雪の星 - Single', 'NEXZ', '2026-12-25')

  it('son seul disque de la semaine, sorti ce jour-là : c’est lui', () => {
    expect(pickAlbum(YUKI, [nexz])).toBe(6850542556)
  })

  it('deux disques la même semaine : on ne choisit pas', () => {
    const remix = album(1, 'SAUCIN’ (Remix)', 'NEXZ', '2026-12-26')
    expect(pickAlbum(YUKI, [nexz, remix])).toBeNull()
  })

  it('un autre artiste ne compte pas, même s’il porte presque le même nom', () => {
    expect(pickAlbum(YUKI, [{ ...nexz, artistName: 'NEXZ Tribute' }])).toBeNull()
  })
})

describe('findAlbum', () => {
  it('cherche le disque, puis toute la discographie', async () => {
    const terms: string[] = []
    const search = async (term: string) => {
      terms.push(term)
      return term === 'Mashiro' ? [album(5, '24/11 - EP', 'ましろ', '2026-08-19')] : []
    }
    const ep = release('MASHIRO (MADEIN) 1st EP – 24/11 (2026)', 'Mashiro', '2026-08-19T09:00:00Z')
    expect(await findAlbum(ep, 'JP', { search, pauseMs: 0 })).toBe(5)
    expect(terms).toEqual(['Mashiro 24 11', 'Mashiro'])
  })
})

describe('linkNewReleases', () => {
  const now = Date.parse('2026-12-25T12:00:00Z')
  const event = (id: string, over = {}) => ({
    id,
    title: id,
    type: 'release',
    hidden: false,
    apple_music_id: null as number | null,
    apple_music_world_id: null as number | null,
    start_at: '2026-12-24T03:00:00.000Z',
    groups: { name: 'CLASSy' },
    ...over,
  })

  it('ne cherche que les disques sortis depuis peu, sans lien', async () => {
    const events = [
      event('White Lullaby'),
      event('Demain', { start_at: '2026-12-26T03:00:00.000Z' }),
      event('Ancien', { start_at: '2026-10-01T03:00:00.000Z' }),
      event('Masqué', { hidden: true }),
      event('Déjà relié', { apple_music_id: 9, apple_music_world_id: 8 }),
    ]
    const find = vi.fn(async (_: unknown, store: string) => (store === 'JP' ? 42 : 43))
    const result = await linkNewReleases(fakeDb({ events }), { find, now })
    expect(find).toHaveBeenCalledTimes(2)
    expect(result).toEqual({ searched: 1, found: ['White Lullaby'], missing: [], error: null })
    expect(events[0]).toMatchObject({ apple_music_id: 42, apple_music_world_id: 43 })
  })

  it('s’arrête au premier refus d’Apple', async () => {
    const find = vi.fn(async () => {
      throw new Error('Apple Music répond 403')
    })
    const db = fakeDb({ events: [event('a'), event('b')] })
    const result = await linkNewReleases(db, { find, now })
    expect(find).toHaveBeenCalledTimes(1)
    expect(result.error).toBe('Apple Music répond 403')
  })
})
