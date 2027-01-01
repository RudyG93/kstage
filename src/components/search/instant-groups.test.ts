import { describe, expect, it } from 'vitest'
import { filterGroups, instantGroupHref, type InstantGroup } from './instant-groups'

const group = (name: string, over: Partial<InstantGroup> = {}): InstantGroup => ({
  slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  name,
  image: null,
  isSolo: false,
  artistSlug: null,
  aliases: [],
  ...over,
})

const GROUPS = [
  group('BTS', { aliases: ['방탄소년단'] }),
  group('i-dle', { slug: 'idle' }),
  group('ZEROBASEONE', { aliases: ['zb1'] }),
  group('IU', { isSolo: true, artistSlug: 'iu' }),
]
const names = (q: string) => filterGroups(GROUPS, q).map((g) => g.name)

describe('filterGroups', () => {
  it('ignore la casse, les tirets et les espaces', () => {
    expect(names('IDLE')).toEqual(['i-dle'])
    expect(names('zero base')).toEqual(['ZEROBASEONE'])
  })
  it('trouve par le nom coréen, l’abréviation et l’ancien nom', () => {
    expect(names('방탄')).toEqual(['BTS'])
    expect(names('ZB1')).toEqual(['ZEROBASEONE'])
    expect(names('(G)I-DLE')).toEqual(['i-dle'])
  })
  it('comprend les surnoms, met le nom exact devant, et deux lettres ne fouillent pas les noms', () => {
    const some = [
      group('KANG DANIEL', { slug: 'kangdaniel' }),
      group('G-Dragon', { slug: 'gdragon' }),
      group('Kai', { slug: 'kai-exo' }),
      group('EXO'),
    ]
    expect(filterGroups(some, 'gd').map((g) => g.name)).toEqual(['G-Dragon'])
    expect(filterGroups(some, 'exo').map((g) => g.name)).toEqual(['EXO', 'Kai'])
  })
  it('ne renvoie rien pour une saisie sans lettre ni chiffre', () => {
    expect(names('--')).toEqual([])
  })
})

it('un soliste mène à sa page artiste', () => {
  expect(instantGroupHref(GROUPS[3])).toBe('/artists/iu')
  expect(instantGroupHref(GROUPS[0])).toBe('/groups/bts')
})
