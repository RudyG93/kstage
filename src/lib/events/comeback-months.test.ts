import { describe, expect, it } from 'vitest'
import {
  buildComebackEntries,
  coveredMonths,
  monthLabel,
  monthSlug,
  neighbours,
  parseMonthSlug,
} from './comeback-months'
import { dayRange } from './date'
import type { UpcomingEvent } from './queries'

const NOW = new Date('2026-12-23T09:00:00Z')

describe('mois couverts', () => {
  it('va de janvier 2026 à trois mois devant', () => {
    const months = coveredMonths(NOW)
    expect(monthSlug(months[0])).toBe('january-2026')
    expect(monthSlug(months.at(-1)!)).toBe('march-2027')
  })
  it('lit une adresse et refuse le reste', () => {
    expect(parseMonthSlug('january-2027', NOW)).toEqual({ year: 2027, month: 1 })
    for (const bad of ['january-2031', 'january-1999', 'foo-2027', '2027-01', 'January-2027']) {
      expect(parseMonthSlug(bad, NOW)).toBeNull()
    }
  })
  it('passe l’année et s’arrête aux bords', () => {
    expect(neighbours({ year: 2026, month: 12 }, NOW).next).toEqual({ year: 2027, month: 1 })
    expect(neighbours({ year: 2026, month: 1 }, NOW).previous).toBeNull()
    expect(monthLabel({ year: 2027, month: 1 }, 'en')).toBe('January 2027')
    expect(monthLabel({ year: 2027, month: 1 }, 'fr')).toBe('janvier 2027')
  })
})

const event = (over: Partial<UpcomingEvent>): UpcomingEvent =>
  ({
    id: 'e',
    slug: null,
    type: 'release',
    status: 'tentative',
    title: 'Nocturne',
    start_at: '2027-01-10T15:00:00.000Z',
    source_url: null,
    groups: { slug: 'onf', name: 'ONF' },
    ...over,
  }) as UpcomingEvent

describe('buildComebackEntries', () => {
  it('mène à la page Spotify du disque quand on la connaît, sinon à la recherche', () => {
    const release = event({
      group_id: 'g',
      title: 'aespa 2nd Album – LEMONADE (2026)',
      start_at: '2026-05-29T04:00:00.000Z',
      apple_music_world_id: 7,
      groups: { slug: 'aespa', name: 'aespa' } as UpcomingEvent['groups'],
    })
    const disc = {
      group_id: 'g',
      mbid: 'd',
      title: 'LEMONADE',
      kind: 'album',
      released_on: '2026-05-29',
      spotify_id: 'x'.repeat(22),
      apple_music_id: null,
    }
    const spotify = (discs: (typeof disc)[]) =>
      buildComebackEntries([release], NOW.toISOString(), null, { albums: [], listed: discs })[0]
        .listen?.spotify
    expect(spotify([disc])).toBe(`https://open.spotify.com/album/${'x'.repeat(22)}`)
    // Le disque d'un autre, ou d'une autre époque, ne compte pas.
    for (const other of [{ group_id: 'h' }, { released_on: '2024-05-29' }, { title: 'Armageddon' }])
      expect(spotify([{ ...disc, ...other }])).toContain('/search/')
  })

  it('fond l’album et son clip en une ligne', () => {
    const rows = buildComebackEntries([
      event({
        id: 'mv',
        type: 'mv',
        slug: 'onf-nocturne',
        status: 'confirmed',
        start_at: '2027-01-11T09:00:00.000Z',
      }),
      event({ id: 'album' }),
    ])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      id: 'album',
      day: '2027-01-11',
      time: null,
      mvSlug: 'onf-nocturne',
    })
  })
  it('une chanson à plusieurs, une sortie : le clip de l’un sert aux deux', () => {
    const source_url = 'https://kpop.fandom.com/wiki/Lowkey'
    const riize = { slug: 'riize', name: 'RIIZE' } as UpcomingEvent['groups']
    const rows = buildComebackEntries([
      event({ id: 'a', source_url }),
      event({ id: 'b', source_url, groups: riize }),
      event({ id: 'mv', type: 'mv', slug: 'riize-nocturne', groups: riize }),
      event({ id: 'later', source_url, start_at: '2027-01-20T15:00:00.000Z' }),
    ])
    expect(rows.map(({ id }) => id)).toEqual(['a', 'later'])
    expect(rows[0].mvSlug).toBe('riize-nocturne')
    expect(rows[0].singers.map(({ name }) => name)).toEqual(['ONF', 'RIIZE'])
  })
  // « ICONIC BY MISTAKE » était deux fois dans la liste de juin : le clip, puis le single.
  it('le clip du même titre, deux jours avant le disque, est sur sa ligne', () => {
    const clip = (title: string, start_at: string) =>
      event({ id: 'mv', type: 'mv', slug: 'x', title, start_at })
    const lines = (...events: UpcomingEvent[]) =>
      buildComebackEntries(events).map(({ id, mvSlug }) => [id, mvSlug])
    const disc = event({ id: 'album' })
    expect(lines(clip("ONF 'Nocturne' MV", '2027-01-08T09:00:00Z'), disc)).toEqual([['album', 'x']])
    // Un autre titre, ou une autre époque : deux lignes.
    expect(lines(clip("ONF 'Sunrise' MV", '2027-01-08T09:00:00Z'), disc)).toHaveLength(2)
    expect(lines(clip("ONF 'Nocturne' MV", '2026-12-28T09:00:00Z'), disc)).toHaveLength(2)
    // Le titre passe avant le jour : l'autre disque sort pourtant le même soir que le clip.
    const other = event({ id: 'other', title: 'Sunrise', start_at: '2027-01-07T15:00:00Z' })
    expect(lines(clip("ONF 'Nocturne' MV", '2027-01-08T09:00:00Z'), other, disc)).toEqual([
      ['other', null],
      ['album', 'x'],
    ])
  })
  it('garde un clip sans album, et deux groupes le même jour', () => {
    const rows = buildComebackEntries([
      event({ id: 'a' }),
      event({
        id: 'b',
        type: 'mv',
        slug: 'x',
        groups: { slug: 'iu', name: 'IU' } as UpcomingEvent['groups'],
      }),
    ])
    expect(rows.map((r) => r.id)).toEqual(['b', 'a'])
  })
})

describe('dayRange', () => {
  it.each([
    ['2027-01-15T15:00:00Z', '2027-01-16T15:00:00Z', 'Jan 16–17'],
    ['2027-01-30T15:00:00Z', '2027-01-31T15:00:00Z', 'Jan 31 – Feb 1'],
    ['2027-02-26T15:00:00Z', '2027-02-26T15:00:00Z', 'Feb 27'],
    ['2027-02-26T15:00:00Z', null, 'Feb 27'],
  ])('%s → %s : %s', (start, end, label) => {
    expect(dayRange(start, end, 'en')).toBe(label)
  })

  it('en français, le jour passe devant le mois', () => {
    const [start, end] = ['2027-01-15T15:00:00Z', '2027-01-16T15:00:00Z']
    expect(dayRange(start, end, 'fr')).toBe('16–17 janv.')
  })

  it('en japonais, le mois et le jour portent parfois le même nombre', () => {
    const [start, end] = ['2026-12-31T15:00:00Z', '2027-01-01T15:00:00Z']
    expect(dayRange(start, end, 'ja')).toBe('1月1–2日')
  })
})
