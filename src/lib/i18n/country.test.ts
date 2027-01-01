import { describe, expect, it } from 'vitest'
import { isInCountryOf } from './country'

describe('isInCountryOf', () => {
  it('le pays du concert est celui où l’on vit', () => {
    const at: [string, string][] = [
      ['Asia/Tokyo', 'Japan'],
      ['Asia/Seoul', 'South Korea'],
      ['Europe/Paris', 'France'],
      ['America/Los_Angeles', 'United States'],
      ['America/Chicago', 'United States'],
      ['America/Sao_Paulo', 'Brazil'],
      ['Asia/Jakarta', 'Indonesia'],
      ['Asia/Hong_Kong', 'Hong Kong'],
      ['Asia/Macau', 'Macau'],
      ['Asia/Taipei', 'Taiwan'],
      ['Europe/London', 'United Kingdom'],
      // Les deux noms d'une même ville : les navigateurs ne s'accordent pas.
      ['Asia/Calcutta', 'India'],
      ['Asia/Kolkata', 'India'],
      ['Asia/Ho_Chi_Minh', 'Vietnam'],
      ['America/Argentina/Buenos_Aires', 'Argentina'],
    ]
    expect(at.filter(([timeZone, country]) => !isInCountryOf(timeZone, country))).toEqual([])
    expect(isInCountryOf('Asia/Tokyo', 'South Korea')).toBe(false)
  })

  it('heure ou pays inconnus : non', () => {
    expect(isInCountryOf(undefined, 'Japan')).toBe(false)
    expect(isInCountryOf('Asia/Tokyo', null)).toBe(false)
    expect(isInCountryOf('Lune/Mer', 'Nulle part')).toBe(false)
  })
})
