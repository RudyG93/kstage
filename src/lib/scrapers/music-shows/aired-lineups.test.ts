import { describe, expect, it } from 'vitest'
import { isFullyRead, nextLineupState } from './aired-lineups'

describe('nextLineupState', () => {
  it('une vidéo prouve le passage, même dans un épisode mal couvert', () => {
    expect(nextLineupState({ hasVideo: true, current: 'unconfirmed', conclusive: false })).toBe(
      'aired',
    )
  })

  it('ne retire jamais un passage déjà constaté', () => {
    // TWICE, Music Core du 2026-11-28 : l'épisode sortait de la fenêtre lue.
    expect(nextLineupState({ hasVideo: false, current: 'aired', conclusive: true })).toBeNull()
  })

  it('sans vidéo, ne tranche que si l’épisode a été lu en entier', () => {
    expect(nextLineupState({ hasVideo: false, current: 'announced', conclusive: false })).toBeNull()
    expect(nextLineupState({ hasVideo: false, current: 'announced', conclusive: true })).toBe(
      'unconfirmed',
    )
  })
})

describe('isFullyRead', () => {
  it('exige d’avoir lu jusqu’avant le jour de diffusion', () => {
    expect(isFullyRead('2026-11-28', Date.parse('2026-11-27T10:00:00+09:00'))).toBe(true)
    expect(isFullyRead('2026-11-28', Date.parse('2026-11-28T16:30:00+09:00'))).toBe(false)
    expect(isFullyRead('2026-11-28', Infinity)).toBe(false)
  })
})
