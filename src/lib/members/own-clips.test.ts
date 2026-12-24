import { describe, expect, it } from 'vitest'
import { isOwnClip } from './own-clips'

describe('isOwnClip', () => {
  it.each([
    ["aespa GISELLE 에스파 지젤 'Love Riot' MV", 'Giselle'],
    ['ITZY RYUJIN "Run Away" M/V @ITZY', 'Ryujin'],
    ["KISS OF LIFE (키스오브라이프) 'Countdown (BELLE Solo)' MV", 'Belle'],
    ["NewJeans (뉴진스) 'Hype Boy' Official MV (HANNI ver.)", 'Hanni'],
    ["MOON SUA X SIYOON (Billlie) | 'SNAP (feat. sokodomo)' M/V", 'Siyoon'],
    ['Choerry ‘Pressure’ Official MV | ARTMS', 'Choerry'],
  ])('%s : clip de %s', (title, name) => {
    expect(isOwnClip(title, name)).toBe(true)
  })

  it.each([
    ["aespa 에스파 'Winter Song' MV", 'Winter'],
    ["aespa 에스파 'KISS N TELL' MV", 'Karina'],
    ["KISS OF LIFE (키스오브라이프) 'Countdown (BELLE Solo)' MV", 'Julie'],
    ["SEVENTEEN 'June (Japanese ver.)' MV", 'June'],
  ])('%s : pas un clip de %s', (title, name) => {
    expect(isOwnClip(title, name)).toBe(false)
  })
})
