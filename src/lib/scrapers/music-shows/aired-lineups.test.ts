import { describe, expect, it } from 'vitest'
import { groupsInTitle, isFullyRead, nextLineupState } from './aired-lineups'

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

describe('groupsInTitle : à qui est ce passage', () => {
  const NAMES: Record<string, string[]> = {
    TWICE: ['트와이스'],
    Nayeon: ['나연'],
    'Stray Kids': ['스트레이 키즈'],
    HyunJin: ['현진'],
    Jin: ['진'],
    IU: [],
  }
  const roster = {
    byNeedle: new Map(
      Object.entries(NAMES).flatMap(([name, aliases]) =>
        [name, ...aliases].map((n) => [n.toLowerCase().replaceAll(' ', ''), name] as const),
      ),
    ),
    nameById: new Map(Object.keys(NAMES).map((name) => [name, name])),
    aliasesById: new Map(Object.entries(NAMES)),
    homes: new Map([
      ['Nayeon', ['TWICE']],
      ['HyunJin', ['Loossemble']],
      ['Jin', ['BTS']],
      ['IU', []],
    ]),
  }
  it.each([
    ['NAYEON (나연(TWICE)) - BABY ANGEL | Show! MusicCore', ['Nayeon']],
    ['BABY ANGEL - 나연 (TWICE) | SBS 261129 방송', ['Nayeon']],
    ['TWICE (트와이스) - LUCKY | Show! MusicCore', ['TWICE']],
    ['HYUNJIN (현진(Stray Kids)) - DANG | Show! MusicCore', ['Stray Kids']],
    ['PARK WOO JIN (박우진) - STAMINA | Show! MusicCore', []],
  ])('%s', (title, artists) => {
    expect(groupsInTitle(title, roster)).toEqual(artists)
  })
})
