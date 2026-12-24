import { describe, expect, it } from 'vitest'
import { translatorFor } from '@/lib/i18n/dictionaries'
import { pickSpotlight, spotlightReason } from './spotlight'

const t = translatorFor('en')
const NOW = Date.parse('2026-12-24T03:00:00Z')
const days = (n: number) => new Date(NOW + n * 86_400_000).toISOString()

describe('spotlightReason', () => {
  it('à venir : le compte à rebours ; sortie : depuis quand', () => {
    const reason = (type: string, n: number) =>
      spotlightReason({ type, start_at: days(n) }, t, 'Asia/Seoul', NOW)
    expect(reason('release', 3)).toBe('Comeback · D-3')
    expect(reason('mv', -7)).toBe('MV out · 1w ago')
    expect(reason('release', -2)).toBe('Release · 2d ago')
  })

  it('le compte à rebours suit le fuseau du visiteur', () => {
    // 25 déc. à 3 h à Tokyo, encore le 24 à Los Angeles.
    const release = { type: 'release', start_at: '2026-12-24T18:00:00Z' }
    expect(spotlightReason(release, t, 'Asia/Tokyo', NOW)).toBe('Comeback · D-1')
    expect(spotlightReason(release, t, 'America/Los_Angeles', NOW)).toBe('Comeback · D-1')
  })
})

describe('pickSpotlight', () => {
  const items = [
    { id: 'begritz', name: 'BEGRITZ' },
    { id: 'skz', name: 'Stray Kids' },
    { id: 'triples', name: 'tripleS' },
    { id: 'bts', name: 'BTS' },
  ]
  const fans = new Map([
    ['begritz', 900],
    ['skz', 25_900_000],
    ['triples', 2_990_000],
    ['bts', 80_000_000],
  ])
  const releases = new Map([
    ['begritz', { type: 'mv', start_at: days(-1) }],
    ['skz', { type: 'mv', start_at: days(-7) }],
    ['triples', { type: 'release', start_at: days(2) }],
  ])

  it('du plus suivi au moins suivi, et seulement ceux qui sortent quelque chose', () => {
    const ids = pickSpotlight(items, releases, fans, t, 'Asia/Tokyo', { nowMs: NOW }).map(
      (e) => e.item.id,
    )
    expect(ids).toEqual(['skz', 'triples', 'begritz'])
  })
})
