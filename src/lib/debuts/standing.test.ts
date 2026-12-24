import { describe, expect, it } from 'vitest'
import { standsOut } from './standing'

const now = Date.parse('2026-12-24T00:00:00Z')

describe('standsOut : ne montrer que ceux qui comptent', () => {
  it.each([
    ['passe la barre, sans date de débuts (NBIG)', { subs: 17_500, fans: 0 }],
    ['connu sur Deezer, sans chaîne (Minnie)', { subs: 0, fans: 7_826 }],
    ['monte vite', { subs: 3_000, fans: 0, subsBefore: 1_340 }],
    ['débute dans dix jours (WONDER ATTACK)', { subs: 4_810, fans: 3, debutDate: '2027-01-04' }],
  ])('%s', (_, standing) => {
    expect(standsOut(standing, now)).toBe(true)
  })

  it.each([
    ['petite audience, stable', { subs: 5_700, fans: 0, subsBefore: 5_650 }],
    ['double, mais de presque rien', { subs: 300, fans: 0, subsBefore: 100 }],
    ['débuts lointains', { subs: 4_000, fans: 0, debutDate: '2026-01-26' }],
    ['aucune trace', { subs: 0, fans: 0, debutDate: '2026-12-26' }],
  ])('reste en réserve : %s', (_, standing) => {
    expect(standsOut(standing, now)).toBe(false)
  })
})
