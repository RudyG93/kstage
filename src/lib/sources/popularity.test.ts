import { describe, expect, it } from 'vitest'
import type { Person } from './owners'
import { fansByGroup } from './popularity'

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
