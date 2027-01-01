import { describe, expect, it } from 'vitest'
import { findByName, type Named } from './by-name'

const GROUPS: Named[] = [
  { name: 'Stray Kids', slug: 'straykids', aliases: ['스트레이키즈'] },
  { name: 'BTS', slug: 'bts', aliases: ['방탄소년단'] },
  { name: 'i-dle', slug: 'idle' },
  { name: 'KANG DANIEL', slug: 'kangdaniel' },
  { name: 'G-Dragon', slug: 'gdragon' },
  { name: 'Sérénité', slug: 'serenite' },
  { name: 'LE SSERAFIM', slug: 'lesserafim' },
]
const names = (query: string) => findByName(GROUPS, query, (group) => group).map((g) => g.name)

describe('findByName', () => {
  it('sans espaces, sans accents, sans ponctuation', () => {
    expect(names('straykids')).toEqual(['Stray Kids'])
    expect(names(' serenite ')).toEqual(['Sérénité'])
    expect(names('(G)I-DLE')).toEqual(['i-dle'])
  })

  it('par son nom coréen, et par le petit nom des fans', () => {
    expect(names('방탄')).toEqual(['BTS'])
    expect(names('스트레이 키즈')).toEqual(['Stray Kids'])
    expect(names('skz')).toEqual(['Stray Kids'])
    expect(names('gd')).toEqual(['G-Dragon'])
  })

  it('pardonne une faute de frappe, si rien d’autre ne répond', () => {
    expect(names('strey kids')).toEqual(['Stray Kids'])
    expect(names('leserafim')).toEqual(['LE SSERAFIM'])
    expect(names('zzzz')).toEqual([])
    expect(names('--')).toEqual([])
  })
})
