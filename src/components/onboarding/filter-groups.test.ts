import { describe, it, expect } from 'vitest'
import { filterGroups, DEFAULT_SHOWN } from './filter-groups'

const g = (name: string, id = name) => ({ id, slug: id.toLowerCase(), name, image: null })
const NO_ALIAS = new Map<string, string[]>()
const many = Array.from({ length: 50 }, (_, i) => g(`Group ${i}`, `id-${i}`))

describe('filterGroups', () => {
  it('requête vide → top 30 (ordre serveur préservé)', () => {
    const out = filterGroups(many, '', NO_ALIAS)
    expect(out).toHaveLength(DEFAULT_SHOWN)
    expect(out[0].id).toBe('id-0')
  })

  it('match sous-chaîne insensible à la casse sur TOUTE la liste', () => {
    const groups = [...many, g('LE SSERAFIM'), g('aespa')]
    expect(filterGroups(groups, 'sserafim', NO_ALIAS).map((x) => x.name)).toEqual(['LE SSERAFIM'])
    expect(filterGroups(groups, 'AES', NO_ALIAS).map((x) => x.name)).toEqual(['aespa'])
  })

  it('pliage des accents (précédent APT : é ↔ e)', () => {
    const groups = [g('Sérénité'), g('IVE')]
    expect(filterGroups(groups, 'serenite', NO_ALIAS).map((x) => x.name)).toEqual(['Sérénité'])
  })

  it('aucun match → liste vide (l’UI affiche un empty state)', () => {
    expect(filterGroups(many, 'zzzz', NO_ALIAS)).toEqual([])
  })

  it('par le nom coréen, une fois les autres noms arrivés', () => {
    const bts = [g('BTS'), g('IVE')]
    expect(filterGroups(bts, '방탄', NO_ALIAS)).toEqual([])
    expect(filterGroups(bts, '방탄', new Map([['bts', ['방탄소년단']]]))).toEqual([bts[0]])
  })

  it('espaces parasites ignorés', () => {
    expect(filterGroups([g('NewJeans')], '  newjeans  ', NO_ALIAS)).toHaveLength(1)
  })
})
