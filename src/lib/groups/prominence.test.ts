import { describe, expect, it } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { discreetGroups, isKnown, refreshProminence, type Presence } from './prominence'

const NOW = Date.parse('2026-12-25T00:00:00Z')
const presence = (over: Partial<Presence>): Presence => ({
  verified: false,
  onTv: false,
  subs: 0,
  lastReleaseAt: '2026-11-01T09:00:00Z',
  ...over,
})

describe('isKnown (audiences réelles du 2026-12-25)', () => {
  it('une émission suffit, ou la liste d’origine', () => {
    expect(isKnown(presence({ onTv: true }), NOW)).toBe(true)
    expect(isKnown(presence({ verified: true, lastReleaseAt: null }), NOW)).toBe(true)
  })
  it('sinon, son public : Cluez 27 700, dearALICE 48 000', () => {
    expect(isKnown(presence({ subs: 27_700 }), NOW)).toBe(false)
    expect(isKnown(presence({ subs: 50_000 }), NOW)).toBe(true)
  })
  it('sans sortie depuis un an, il en faut le double : ablume, 98 600, 2025', () => {
    const quiet = { lastReleaseAt: '2025-05-09T09:00:00Z' }
    expect(isKnown(presence({ ...quiet, subs: 98_600 }), NOW)).toBe(false)
    expect(isKnown(presence({ ...quiet, subs: 120_000 }), NOW)).toBe(true)
  })
})

describe('discreetGroups', () => {
  it('MISAMO suit TWICE, même sans chaîne ; Bliss ne suit personne', () => {
    const people = [
      { id: 'momo', group_id: 'twice', canonical_id: null },
      { id: 'misamo-momo', group_id: 'misamo', canonical_id: 'momo' },
      { id: 'han-seo-in', group_id: 'bliss', canonical_id: null },
    ]
    const hidden = discreetGroups(['twice', 'misamo', 'bliss'], new Set(['twice']), people)
    expect([...hidden]).toEqual(['bliss'])
  })
  it('un soliste connu entraîne son groupe d’origine, dans les deux sens', () => {
    const people = [
      { id: 'solo', group_id: 'solo', canonical_id: null },
      { id: 'member', group_id: 'group', canonical_id: 'solo' },
    ]
    expect(discreetGroups(['solo', 'group'], new Set(['group']), people).size).toBe(0)
    expect(discreetGroups(['solo', 'group'], new Set(['solo']), people).size).toBe(0)
  })
})

describe('refreshProminence', () => {
  it('déplace dans les deux sens, et ne touche pas au choix de Rudy', async () => {
    const group = (id: string, discreet: boolean, discreet_locked = false) => ({
      id,
      name: id,
      confidence: 'monitored',
      discreet,
      discreet_locked,
    })
    const groups = [
      group('petit', false),
      group('monte', true),
      group('garde', false, true),
      group('cache', true, true),
    ]
    const recent = new Date(Date.now() - 86_400_000).toISOString()
    const events = [
      { id: 'e1', group_id: 'monte', type: 'music_show', hidden: false, start_at: recent },
      { id: 'e2', group_id: 'cache', type: 'music_show', hidden: false, start_at: recent },
    ]
    const summary = await refreshProminence(fakeDb({ groups, events, sources: [], members: [] }))
    expect(summary).toMatchObject({ discreet: 2, raised: ['monte'], lowered: ['petit'] })
    expect(groups.map(({ discreet }) => discreet)).toEqual([true, false, false, true])
  })
  it('sort de quarantaine MISAMO, trois membres de TWICE, mais pas Bliss', async () => {
    const group = (id: string, confidence: string) => ({
      id,
      name: id,
      confidence,
      discreet: false,
      discreet_locked: false,
    })
    const groups = [
      group('twice', 'verified'),
      group('misamo', 'candidate'),
      group('bliss', 'candidate'),
    ]
    const members = [
      { id: 'momo', group_id: 'twice', canonical_id: null },
      { id: 'misamo-momo', group_id: 'misamo', canonical_id: 'momo' },
    ]
    const { trusted } = await refreshProminence(
      fakeDb({ groups, events: [], sources: [], members }),
    )
    expect(trusted).toEqual(['misamo'])
    expect(groups.map(({ confidence }) => confidence)).toEqual([
      'verified',
      'monitored',
      'candidate',
    ])
  })
})
