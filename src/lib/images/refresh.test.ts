import { describe, expect, it } from 'vitest'
import { photosBroken, type MemberPhotosSummary } from './refresh'

const run = (over: Partial<MemberPhotosSummary>): MemberPhotosSummary => ({
  checked: 100,
  updated: 0,
  misses: 40,
  failures: 0,
  firstError: null,
  batchFailures: 0,
  apiErrors: 0,
  sharedRejected: 0,
  apiBlocked: false,
  ...over,
})

describe('photosBroken', () => {
  it('voit la panne du 2026-09-12 : tout échoue, mais sous la moitié du lot', () => {
    expect(photosBroken(run({ failures: 12 }))).toBe(true)
    expect(photosBroken(run({ failures: 44 }))).toBe(true)
  })
  it('laisse passer un run sans rien à télécharger, ou avec quelques ratés', () => {
    expect(photosBroken(run({}))).toBe(false)
    expect(photosBroken(run({ failures: 1 }))).toBe(false)
    expect(photosBroken(run({ failures: 6, updated: 9 }))).toBe(false)
  })
  it('garde les autres signaux', () => {
    expect(photosBroken(run({ apiBlocked: true }))).toBe(true)
    expect(photosBroken(run({ failures: 60, updated: 5 }))).toBe(true)
  })
})
