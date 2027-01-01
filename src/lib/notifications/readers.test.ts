import { describe, expect, it } from 'vitest'
import { readersOf } from './readers'

const settings = (user_id: string, over = {}) => ({
  user_id,
  time_zone: null,
  device_time_zone: null,
  locale: null,
  ...over,
})

describe('readersOf', () => {
  it('l’heure choisie, sinon celle de l’appareil, sinon rien', () => {
    const { timeZones, locales } = readersOf([
      settings('a', { time_zone: 'Asia/Tokyo', device_time_zone: 'Europe/Paris', locale: 'ja' }),
      settings('b', { device_time_zone: 'Europe/Paris' }),
      settings('c', { time_zone: 'Lune/Mer', device_time_zone: 'America/Lima' }),
      settings('d'),
    ])
    expect([...timeZones]).toEqual([
      ['a', 'Asia/Tokyo'],
      ['b', 'Europe/Paris'],
      ['c', 'America/Lima'],
    ])
    expect([...locales]).toEqual([['a', 'ja']])
  })
})
