import { describe, expect, it } from 'vitest'
import { isLeftoverLineup } from './leftover'

describe('isLeftoverLineup', () => {
  const last = new Set(['monsta-x', 'soyeon', 'unis', 'minho', 'verivery', '82major'])

  it('même programme que la semaine passée : la page n’a pas encore changé', () => {
    expect(isLeftoverLineup([...last], last, true)).toBe(true)
    expect(isLeftoverLineup(['monsta-x', 'soyeon', 'unis', 'minho', 'tuide'], last, true)).toBe(
      true,
    )
  })

  it('un vrai nouveau programme garde quelques artistes en promotion', () => {
    expect(isLeftoverLineup(['soyeon', '82major', 'le-sserafim', 'jisoo', 'ive'], last, true)).toBe(
      false,
    )
  })

  it('trop court pour juger', () => {
    expect(isLeftoverLineup(['soyeon', 'unis'], last, true)).toBe(false)
  })

  it('même daté, un programme identique à l’épisode d’avant est une copie', () => {
    // Music Core du 19 décembre 2026, recopié sur le 2 janvier.
    expect(isLeftoverLineup([...last], last)).toBe(true)
    // Deux vrais épisodes de suite se ressemblent souvent : douze artistes sur quatorze.
    expect(isLeftoverLineup(['monsta-x', 'soyeon', 'unis', 'minho', 'tuide'], last)).toBe(false)
    expect(isLeftoverLineup(['monsta-x', 'soyeon', 'unis', 'minho', 'verivery'], last)).toBe(false)
  })
})
