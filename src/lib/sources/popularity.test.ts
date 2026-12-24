import { describe, expect, it } from 'vitest'
import { fansByGroup } from './popularity'

const channel = (group_id: string, channel_id: string, subscriber_count: number) => ({
  group_id,
  channel_id,
  url: `https://www.youtube.com/channel/${channel_id}`,
  subscriber_count,
})

describe('fansByGroup', () => {
  it('ignore la chaîne du label, garde la plus grande des siennes', () => {
    const fans = fansByGroup([
      channel('cortis', 'hybe', 83_500_000),
      channel('illit', 'hybe', 83_500_000),
      channel('cortis', 'cortis', 8_500_000),
      channel('illit', 'illit', 8_310_000),
      channel('lngshot', 'lngshot', 2_360_000),
      channel('lngshot', 'morevision', 403_000),
    ])
    expect(fans.get('cortis')).toBe(8_500_000)
    expect(fans.get('illit')).toBe(8_310_000)
    expect(fans.get('lngshot')).toBe(2_360_000)
  })

  it('un groupe sans chaîne à lui n’a pas de chiffre', () => {
    const fans = fansByGroup([channel('a', 'label', 5), channel('b', 'label', 5)])
    expect(fans.size).toBe(0)
  })
})
