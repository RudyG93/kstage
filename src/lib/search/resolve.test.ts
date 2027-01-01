import { describe, expect, it } from 'vitest'
import { isOnlyGuess, rankGroups, resolveQuery, type Findable } from './resolve'

const artist = (slug: string, name: string, over: Partial<Findable> = {}): Findable => ({
  id: slug,
  slug,
  name,
  name_aliases: null,
  ...over,
})
// Les vrais artistes qui se gênaient, avec leurs vrais alias.
const ARTISTS = [
  artist('blackpink', 'Blackpink', { name_aliases: ['블랙핑크'], agency: 'YG Entertainment' }),
  artist('apink', 'Apink', { name_aliases: ['에이핑크'], agency: 'IST Entertainment' }),
  artist('pinkverse', 'PINKVERSE'),
  artist('lee-know', 'Lee Know', { name_aliases: ['리노'], agency: 'JYP Entertainment' }),
  artist('lee-suhyun', 'Lee Suhyun', { name_aliases: ['이수현', 'Lee Soohyun'] }),
  artist('mark', 'Mark', { name_aliases: ['Mark Lee', '마크'] }),
  artist('gdragon', 'G-Dragon', { name_aliases: ['지드래곤'] }),
  artist('dragon-pony', 'Dragon Pony'),
  artist('kangdaniel', 'KANG DANIEL'),
  artist('straykids', 'Stray Kids', { agency: 'JYP Entertainment' }),
  artist('seulgi', 'Seulgi', { name_aliases: ['슬기'] }),
  artist('hyeju', 'HyeJu', { name_aliases: ['혜주', 'Olivia Hye'] }),
  artist('katseye', 'KATSEYE', { agency: 'HYBE · Geffen Records' }),
  artist('bang-ye-dam', 'Bang Ye Dam', { name_aliases: ['방예담'] }),
  artist('ampers-one', 'AMPERS&ONE'),
  artist('babymonster', 'BABYMONSTER'),
  artist('aespa', 'aespa', { name_aliases: ['에스파'] }),
  artist('ive', 'IVE', { name_aliases: ['아이브'] }),
  artist('idle', 'i-dle', { name_aliases: ['여자아이들'] }),
  artist('zerobaseone', 'ZEROBASEONE', { name_aliases: ['제로베이스원', 'ZB1'] }),
  artist('txt', 'TXT', { name_aliases: ['TOMORROW X TOGETHER'] }),
  artist('kissoflife', 'Kiss of Life', { name_aliases: ['Kiseu obeu raipeu Kisuoburaifu'] }),
  artist('nct127', 'NCT 127'),
  artist('nctdream', 'NCT DREAM'),
]
const resolve = (query: string) => resolveQuery(query, ARTISTS)
const named = (query: string) => {
  const { groupIds, titleWords, confidence } = resolve(query)
  return confidence === 'named' ? [groupIds.join(), titleWords.join(' ')] : confidence
}

describe('ce qu’une saisie nomme', () => {
  it.each([
    // Un nom en plusieurs mots : chaque mot seul en ouvrait un autre.
    ['black pink', 'blackpink', ''],
    ['lee know', 'lee-know', ''],
    ['g dragon', 'gdragon', ''],
    ['mark lee', 'mark', ''],
    ['tomorrow x together', 'txt', ''],
    // Le nom, puis la chanson ou le membre.
    ['apink 15th season', 'apink', '15th season'],
    ['asa babymonster', 'babymonster', 'asa'],
    ['ive rebel heart', 'ive', 'rebel heart'],
    // Les surnoms des fans, le coréen, la ponctuation.
    ['skz', 'straykids', ''],
    ['bp', 'blackpink', ''],
    ['kiof', 'kissoflife', ''],
    ['zb1', 'zerobaseone', ''],
    ['블랙핑크', 'blackpink', ''],
    ['(G)I-DLE', 'idle', ''],
    // En train de s'écrire.
    ['blackpi', 'blackpink', ''],
    ['stray ki', 'straykids', ''],
    ['nct', 'nct127,nctdream', ''],
  ])('%s', (query, ids, words) => {
    expect(named(query)).toEqual([ids, words])
  })

  it('un bout de nom est moins sûr : les titres passent devant', () => {
    // « AMPERS&ONE » contient « person », et l'album d'IU restait introuvable.
    expect(resolve('unknown person')).toEqual({
      groupIds: ['ampers-one'],
      titleWords: ['unknown'],
      confidence: 'part',
    })
    expect(resolve('tomorrow together')).toMatchObject({ groupIds: ['txt'], confidence: 'part' })
  })

  it('une faute de frappe se suppose, sans jamais le dire sûr', () => {
    for (const [query, slug] of [
      ['blakpink', 'blackpink'],
      ['strey kids', 'straykids'],
      ['aepsa', 'aespa'],
      ['babymonstre', 'babymonster'],
    ]) {
      expect(resolve(query)).toEqual({ groupIds: [slug], titleWords: [], confidence: 'guess' })
    }
    expect(resolve('babymonstre batter up')).toMatchObject({
      groupIds: ['babymonster'],
      titleWords: ['batter', 'up'],
    })
  })

  it('un mot ordinaire ne désigne personne', () => {
    for (const query of ['music bank', 'tokyo', 'hybe', 'comeback', '--']) {
      expect(resolve(query).groupIds).toEqual([])
    }
  })
})

describe('les artistes qui répondent', () => {
  const rank = (query: string) => rankGroups(ARTISTS, new Map(), query, 5).map(({ id }) => id)

  it('le nom exact d’abord, puis ce qui le contient', () => {
    expect(rank('dragon')).toEqual(['dragon-pony', 'gdragon'])
    expect(rank('gd')).toEqual(['gdragon', 'kangdaniel'])
  })

  it('le nom d’une agence mène à ses artistes, les plus suivis d’abord', () => {
    const fans = new Map([['straykids', 30_000_000]])
    expect(rankGroups(ARTISTS, fans, 'jyp', 5).map(({ id }) => id)).toEqual([
      'straykids',
      'lee-know',
    ])
    expect(rank('hybe')).toEqual(['katseye'])
    expect(rank('entertainment')).toEqual([])
  })

  it('dit quand il a fallu supposer une faute', () => {
    expect(rank('séoul')).toEqual(['seulgi'])
    expect(isOnlyGuess(ARTISTS, 'séoul')).toBe(true)
    expect(isOnlyGuess(ARTISTS, 'seulgi')).toBe(false)
  })

  it('un alias bruité ne ressemble à personne', () => {
    expect(rank('kiseuxbeu')).toEqual([])
  })
})
