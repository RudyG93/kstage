import { describe, expect, it } from 'vitest'
import type { Person } from './owners'
import { fansByGroup, fansForRanking } from './popularity'

const channel = (group_id: string, channel_id: string, subscriber_count: number) => ({
  group_id,
  channel_id,
  url: `https://www.youtube.com/channel/${channel_id}`,
  subscriber_count,
})
/** « Rosé, chez BLACKPINK » : sa page à elle, `rose`, est sa fiche principale. */
const member = (group_id: string, id: string, canonical_id: string | null = null): Person => ({
  id,
  group_id,
  canonical_id,
})

describe('fansByGroup', () => {
  it('ignore la chaîne du label, garde la plus grande des siennes', () => {
    const fans = fansByGroup(
      [
        channel('cortis', 'hybe', 83_500_000),
        channel('illit', 'hybe', 83_500_000),
        channel('cortis', 'cortis', 8_500_000),
        channel('illit', 'illit', 8_310_000),
        channel('lngshot', 'lngshot', 2_360_000),
        channel('lngshot', 'morevision', 403_000),
      ],
      [member('cortis', 'martin'), member('illit', 'wonhee')],
    )
    expect(fans.get('cortis')).toBe(8_500_000)
    expect(fans.get('illit')).toBe(8_310_000)
    expect(fans.get('lngshot')).toBe(2_360_000)
  })

  it('un groupe sans chaîne à lui n’a pas de chiffre', () => {
    const fans = fansByGroup([channel('a', 'label', 5), channel('b', 'label', 5)], [])
    expect(fans.size).toBe(0)
  })

  it('une chaîne partagée avec ses seuls membres est celle du groupe, pas la leur', () => {
    const fans = fansByGroup(
      [
        channel('blackpink', 'bp', 102_000_000),
        channel('rose', 'bp', 102_000_000),
        channel('rose', 'rose', 20_500_000),
        channel('jisoo', 'bp', 102_000_000),
      ],
      [
        member('blackpink', 'bp-rose', 'rose'),
        member('blackpink', 'bp-jisoo', 'jisoo'),
        member('blackpink', 'bp-lisa', 'lisa'),
        member('rose', 'rose'),
        member('jisoo', 'jisoo'),
      ],
    )
    expect([...fans]).toEqual([
      ['blackpink', 102_000_000],
      ['rose', 20_500_000],
    ])
  })

  it('un duo de ses membres ne la lui prend pas non plus', () => {
    const fans = fansByGroup(
      [
        channel('dreamcatcher', 'dc', 1_780_000),
        channel('uau', 'dc', 1_780_000),
        channel('handong', 'dc', 1_780_000),
      ],
      [
        member('dreamcatcher', 'jiu'),
        member('dreamcatcher', 'sua'),
        member('dreamcatcher', 'dc-handong', 'handong'),
        member('uau', 'uau-jiu', 'jiu'),
        member('uau', 'uau-sua', 'sua'),
        member('handong', 'handong'),
      ],
    )
    expect([...fans]).toEqual([['dreamcatcher', 1_780_000]])
  })

  it('un label et son soliste restent un label', () => {
    const fans = fansByGroup(
      [
        channel('ateez', 'kq', 3_500_000),
        channel('xikers', 'kq', 3_500_000),
        channel('mingi', 'kq', 3_500_000),
      ],
      [member('ateez', 'az-mingi', 'mingi'), member('mingi', 'mingi'), member('xikers', 'minjae')],
    )
    expect(fans.size).toBe(0)
  })
})

describe('fansForRanking', () => {
  const people = [
    member('bts', 'bts-jk', 'jk'),
    member('bts', 'bts-v', 'v'),
    member('bts', 'bts-jin'),
    member('bts', 'bts-rm'),
    member('jk', 'jk'),
    member('v', 'v'),
    member('twice', 'momo'),
    member('twice', 'sana'),
    member('twice', 'jihyo'),
    member('twice', 'tz'),
    member('misamo', 'misamo-momo', 'momo'),
    member('misamo', 'misamo-sana', 'sana'),
    member('iu', 'iu'),
    member('inconnu', 'inconnu'),
  ]
  const fans = new Map([
    ['bts', 88],
    ['twice', 20],
    ['iu', 11],
    ['v', 30],
  ])

  it('un soliste a au moins sa part de la chaîne de son groupe', () => {
    const ranked = fansForRanking(fans, people)
    expect(ranked.get('jk')).toBe(22)
    // Sa chaîne, quand elle compte plus.
    expect(ranked.get('v')).toBe(30)
    expect(fansForRanking(new Map([...fans, ['v', 1]]), people).get('v')).toBe(22)
    // Trois de TWICE ont trois parts ; ici, deux sur quatre.
    expect(ranked.get('misamo')).toBe(10)
    expect(ranked.has('inconnu')).toBe(false)
    expect([...ranked].sort(([, a], [, b]) => b - a).map(([id]) => id)).toEqual([
      'bts',
      'v',
      'jk',
      'twice',
      'iu',
      'misamo',
    ])
  })
})
