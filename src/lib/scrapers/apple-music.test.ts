import { describe, expect, it, vi } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { linkNewReleases, pickAlbum, type StoreAlbum } from './apple-music'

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

  it('refuse un autre disque du même artiste, et le bon nom à une autre date', () => {
    expect(pickAlbum(release('Hard', 'SHINee', '2026-06-01T09:00:00Z'), SHINEE)).toBeNull()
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

describe('linkNewReleases', () => {
  const now = Date.parse('2026-12-25T12:00:00Z')
  const event = (id: string, over = {}) => ({
    id,
    title: id,
    type: 'release',
    hidden: false,
    apple_music_id: null,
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
      event('Déjà relié', { apple_music_id: 9 }),
    ]
    const find = vi.fn(async () => 42)
    const result = await linkNewReleases(fakeDb({ events }), { find, pauseMs: 0, now })
    expect(find).toHaveBeenCalledTimes(1)
    expect(result).toEqual({ searched: 1, found: ['White Lullaby'], missing: [], error: null })
    expect(events[0].apple_music_id).toBe(42)
  })

  it('s’arrête au premier refus d’Apple', async () => {
    const find = vi.fn(async () => {
      throw new Error('Apple Music répond 403')
    })
    const db = fakeDb({ events: [event('a'), event('b')] })
    const result = await linkNewReleases(db, { find, pauseMs: 0, now })
    expect(find).toHaveBeenCalledTimes(1)
    expect(result.error).toBe('Apple Music répond 403')
  })
})
