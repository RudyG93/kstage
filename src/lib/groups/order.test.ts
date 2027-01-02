import { describe, expect, it } from 'vitest'
import { withHomeReleases } from './activity'
import { byFame, toPickFrom } from './order'

const artist = (id: string, over = {}) => ({
  id,
  name: id,
  disbanded_on: null,
  on_hiatus: false,
  discreet: false,
  ...over,
})
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()

const FANS = new Map([
  ['BLACKPINK', 98_000_000],
  ['BTS', 82_000_000],
  ['Jung Kook', 11_700_000],
  ['IU', 11_000_000],
  ['NewJeans', 8_000_000],
  ['FTISLAND', 700_000],
])
const RELEASES = new Map([
  ...['BLACKPINK', 'Jung Kook', 'IU', 'FTISLAND'].map((id) => [id, daysAgo(30)] as const),
  ['BTS', daysAgo(500)], // un an et demi entre deux albums : toujours à sa place
  ['NewJeans', daysAgo(900)],
])
const ALL = ['FTISLAND', 'NewJeans', 'Jung Kook', 'IU', 'BTS', 'BLACKPINK'].map((id) => artist(id))

describe('byFame', () => {
  it('du plus suivi au moins suivi, ceux dont on n’attend plus rien à la fin', () => {
    expect(ALL.toSorted(byFame(FANS, RELEASES)).map(({ id }) => id)).toEqual([
      'BLACKPINK',
      'BTS',
      'Jung Kook',
      'IU',
      'FTISLAND',
      'NewJeans',
    ])
  })
})

it('un soliste est en activité tant que son groupe l’est', () => {
  const own = new Map([...RELEASES, ['Jung Kook', daysAgo(900)]])
  const shown = (releases: ReadonlyMap<string, string>) =>
    ALL.toSorted(byFame(FANS, releases)).map(({ id }) => id)
  expect(shown(own).at(-2)).toBe('Jung Kook')
  const bts = [{ soloId: 'Jung Kook', groupId: 'BTS' }]
  expect(shown(withHomeReleases(own, bts)).indexOf('Jung Kook')).toBe(2)
  // Sans groupe en activité, il ferme la liste comme les autres.
  expect(withHomeReleases(own, [{ soloId: 'Jung Kook', groupId: 'inconnu' }])).toEqual(own)
})

describe('toPickFrom', () => {
  it('un soliste qui a un groupe passe après les groupes, un discret ferme la liste', () => {
    const artists = [...ALL, artist('Nebula', { discreet: true })]
    const shown = toPickFrom(artists, byFame(FANS, RELEASES), [{ soloId: 'Jung Kook' }])
    expect(shown.map(({ id }) => id)).toEqual([
      'BLACKPINK',
      'BTS',
      'IU',
      'FTISLAND',
      'NewJeans',
      'Jung Kook',
      'Nebula',
    ])
  })
})
