import { describe, expect, it } from 'vitest'
import { fr } from '@/lib/i18n/fr'
import { createTranslate } from '@/lib/i18n/translate'
import { ACTIVITY_RANK, activityLabel, activityOf, activityStatus } from './activity'

const NOW = Date.parse('2026-12-25T00:00:00Z')
const monthsAgo = (n: number) => new Date(NOW - n * 30.44 * 86_400_000).toISOString()
const t = createTranslate('fr', fr)
const together = { disbanded_on: null, on_hiatus: false }

describe('activityStatus : le silence depuis la dernière sortie', () => {
  it('moins de 12 mois, de 12 à 24, au-delà', () => {
    expect(activityStatus(monthsAgo(11), NOW)).toBe('active')
    expect(activityStatus(monthsAgo(13), NOW)).toBe('quiet')
    expect(activityStatus(monthsAgo(25), NOW)).toBe('dormant')
  })
  it('aucune sortie connue', () => {
    expect(activityStatus(null, NOW)).toBe('dormant')
    expect(activityStatus('pas une date', NOW)).toBe('dormant')
  })
})

describe('ce que dit la tuile', () => {
  const label = (group: Parameters<typeof activityOf>[0], last: string | null) =>
    activityLabel(activityOf(group, last, NOW), t)

  it('un silence n’est pas une pause', () => {
    expect(label(together, '2025-07-04T00:00:00Z')).toBe('Rien depuis 2025')
    expect(label(together, '2023-07-04T00:00:00Z')).toBe('Rien depuis 2023')
    expect(label({ ...together, on_hiatus: true }, '2025-07-04T00:00:00Z')).toBe('En pause')
  })
  it('séparé, même après une sortie récente (UNIS)', () => {
    expect(label({ disbanded_on: '2026-09-26', on_hiatus: false }, '2026-09-23T09:00:00Z')).toBe(
      'Séparé en 2026',
    )
  })
  it('se tait pour un artiste en activité, ou quand on ne sait pas', () => {
    expect(label(together, monthsAgo(1))).toBeNull()
    expect(label(together, null)).toBeNull()
  })
  it('range les séparés à la fin', () => {
    expect(Math.max(...Object.values(ACTIVITY_RANK))).toBe(ACTIVITY_RANK.disbanded)
  })
})
