import { describe, expect, it } from 'vitest'
import { koreanName, nameKeys, samePersonInGroup } from './names'

const born = (stage_name: string, birthday: string | null = null) => ({ stage_name, birthday })

describe('samePersonInGroup', () => {
  it('« Kenshin » et « Sakurada Kenshin », « Hitomi » et « Honda, Hitomi »', () => {
    expect(samePersonInGroup(born('Kenshin'), born('Sakurada Kenshin', '2007-12-02'))).toBe(true)
    expect(samePersonInGroup(born('Honda, Hitomi'), born('Hitomi'))).toBe(true)
  })
  it('garde deux personnes distinctes', () => {
    expect(samePersonInGroup(born('Kim Minji'), born('Lee Minji'))).toBe(false)
    expect(samePersonInGroup(born('Jihu', '2006-02-13'), born('Jiho', '2006-02-13'))).toBe(false)
    expect(samePersonInGroup(born('Yuna', '2000-01-01'), born('Shin Yuna', '2003-12-09'))).toBe(
      false,
    )
  })
})

it('nameKeys : un nom de famille seul ne désigne personne', () => {
  expect([...nameKeys('Mark Lee')]).toEqual(['marklee', 'mark'])
  expect([...nameKeys('Kim Dong-han')]).toEqual(['kimdonghan', 'donghan'])
})

it('koreanName : le nom de scène, avant l’état civil', () => {
  expect(koreanName(['リノ', '리노', '이민호'])).toBe('리노')
  expect(koreanName(['A2O 메이'])).toBe('A2O 메이')
  expect(koreanName(['カリナ'])).toBeUndefined()
  expect(koreanName(null)).toBeUndefined()
})
