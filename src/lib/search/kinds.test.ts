import { describe, expect, it } from 'vitest'
import { askedKind } from './kinds'

describe('askedKind : ce que la saisie demande', () => {
  it.each([
    ['aespa concert', { kind: 'concert', rest: 'aespa' }],
    ['concert tokyo', { kind: 'concert', rest: 'tokyo' }],
    ['the boyz comeback', { kind: 'release', rest: 'the boyz' }],
    ['tournée ateez', { kind: 'concert', rest: 'ateez' }],
    ['에스파 콘서트', { kind: 'concert', rest: '에스파' }],
    ['twice comeback', { kind: 'release', rest: 'twice' }],
    ['newjeans m/v', { kind: 'mv', rest: 'newjeans' }],
  ])('%s', (query, asked) => {
    expect(askedKind(query)).toEqual(asked)
  })

  it('un pays, dans toutes nos langues, même en plusieurs mots', () => {
    const where = (query: string) => {
      const asked = askedKind(query)
      return [asked?.country, asked?.rest]
    }
    expect(where('concert japon')).toEqual(['Japan', ''])
    expect(where('일본 콘서트')).toEqual(['Japan', ''])
    expect(where('concert ateez corée du sud')).toEqual(['South Korea', 'ateez'])
    expect(where('concerts corée')).toEqual(['South Korea', ''])
    expect(where('conciertos estados unidos')).toEqual(['United States', ''])
    expect(where('twice tour hong kong')).toEqual(['Hong Kong', 'twice'])
    expect(where('concerts in the netherlands')).toEqual(['Netherlands', ''])
    expect(where('kiss of life concert japan')).toEqual(['Japan', 'kiss of life'])
  })

  it('le mot seul ne demande rien, un titre non plus', () => {
    expect(askedKind('concert')).toBeNull()
    expect(askedKind('love riot')).toBeNull()
    expect(askedKind('the show')).toBeNull()
    expect(askedKind('world tour 2027')).toBeNull()
  })
})
