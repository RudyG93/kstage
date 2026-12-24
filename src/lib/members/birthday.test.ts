import { describe, expect, it } from 'vitest'
import { daysToBirthday, maknaeOf, zodiacSign } from './birthday'

describe('zodiacSign', () => {
  it('change au bon jour, y compris autour du Nouvel An', () => {
    expect(zodiacSign('2000-04-11')).toBe('Aries')
    expect(zodiacSign('2000-04-19')).toBe('Aries')
    expect(zodiacSign('2000-04-20')).toBe('Taurus')
    expect(zodiacSign('2001-01-01')).toBe('Capricorn')
    expect(zodiacSign('2001-12-31')).toBe('Capricorn')
  })
})

describe('daysToBirthday', () => {
  it('compte jusqu’au prochain, zéro le jour même', () => {
    expect(daysToBirthday('2000-04-11', '2026-12-24')).toBe(108)
    expect(daysToBirthday('2001-01-01', '2026-12-24')).toBe(8)
    expect(daysToBirthday('1999-12-24', '2026-12-24')).toBe(0)
  })

  it('né un 29 février : le 1er mars les années sans', () => {
    expect(daysToBirthday('2004-02-29', '2027-02-27')).toBe(2)
    expect(daysToBirthday('2004-02-29', '2028-02-27')).toBe(2)
  })
})

describe('maknaeOf', () => {
  const m = (id: string, birthday: string | null) => ({ id, birthday })

  it('désigne le plus jeune, jamais au hasard', () => {
    expect(maknaeOf([m('a', '2000-04-11'), m('b', '2002-10-23')])).toBe('b')
    expect(maknaeOf([m('a', '2000-04-11'), m('b', null)])).toBeNull()
    expect(maknaeOf([m('a', '2002-10-23'), m('b', '2002-10-23')])).toBeNull()
    expect(maknaeOf([m('a', '2000-04-11')])).toBeNull()
  })
})
