import { describe, expect, it } from 'vitest'
import { isLeftoverLineup } from './leftover'

describe('isLeftoverLineup', () => {
  const last = new Set(['monsta-x', 'soyeon', 'unis', 'minho', 'verivery', '82major'])

  it('même programme que la semaine passée : la page n’a pas encore changé', () => {
    expect(isLeftoverLineup([...last], last)).toBe(true)
    expect(isLeftoverLineup(['monsta-x', 'soyeon', 'unis', 'minho', 'tuide'], last)).toBe(true)
  })

  it('un vrai nouveau programme garde quelques artistes en promotion', () => {
    expect(isLeftoverLineup(['soyeon', '82major', 'le-sserafim', 'jisoo', 'ive'], last)).toBe(false)
  })

  it('trop court pour juger', () => {
    expect(isLeftoverLineup(['soyeon', 'unis'], last)).toBe(false)
  })
})
