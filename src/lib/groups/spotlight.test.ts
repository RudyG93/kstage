import { describe, expect, it } from 'vitest'
import { translatorFor } from '@/lib/i18n/dictionaries'
import { pickSpotlight, spotlightNews } from './spotlight'

const t = translatorFor('en')
const NOW = Date.parse('2026-12-24T03:00:00Z')
const days = (n: number) => new Date(NOW + n * 86_400_000).toISOString()

describe('spotlightNews', () => {
  const news = (type: string, title: string, n: number) =>
    spotlightNews({ type, title, start_at: days(n) }, 'aespa', t, 'Asia/Seoul', NOW)

  it('nomme ce qui sort, clip ou disque', () => {
    expect(news('mv', "aespa 에스파 'Love Riot' MV", -7)).toEqual({
      title: 'Love Riot',
      when: '1w ago',
      isClip: true,
    })
    expect(news('release', 'aespa 7th Mini Album – KISS (2026)', 3)).toEqual({
      title: 'KISS',
      when: 'D-3',
      isClip: false,
    })
  })

  it('le compte à rebours suit le fuseau du visiteur', () => {
    // 25 déc. à 3 h à Tokyo, encore le 24 à Los Angeles.
    const release = { type: 'release', title: 'X', start_at: '2026-12-24T18:00:00Z' }
    expect(spotlightNews(release, 'aespa', t, 'Asia/Tokyo', NOW).when).toBe('D-1')
    expect(spotlightNews(release, 'aespa', t, 'America/Los_Angeles', NOW).when).toBe('D-1')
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
    ['begritz', { type: 'mv', title: 'X', start_at: days(-1) }],
    ['skz', { type: 'mv', title: 'X', start_at: days(-7) }],
    ['triples', { type: 'release', title: 'X', start_at: days(2) }],
  ])

  it('du plus suivi au moins suivi, et seulement ceux qui sortent quelque chose', () => {
    const ids = pickSpotlight(items, releases, fans, t, 'Asia/Tokyo', { nowMs: NOW }).map(
      (e) => e.item.id,
    )
    expect(ids).toEqual(['skz', 'triples', 'begritz'])
  })
})
