import { describe, expect, it } from 'vitest'
import { dropPreempted } from './preemptions'
import type { ParsedLineup } from './types'

const lineup = (show: ParsedLineup['show'], startAtIso: string): ParsedLineup => ({
  show,
  episodeNumber: null,
  startAtIso,
  isHighlight: false,
  artistsRaw: ['ONF', 'ILLIT', 'ENHYPEN'],
  sourceLabel: 'mock',
})

describe('dropPreempted', () => {
  it('écarte le lineup d’un jour déprogrammé, et lui seul', () => {
    const off = lineup('m-countdown', '2026-12-24T09:00:00.000Z')
    const otherShow = lineup('music-core', '2026-12-24T06:15:00.000Z')
    const otherDay = lineup('m-countdown', '2027-01-14T09:00:00.000Z')
    const kept = dropPreempted(
      [off, otherShow, otherDay],
      [{ show_title: 'M Countdown', kst_day: '2026-12-24' }],
    )
    expect(kept).toEqual([otherShow, otherDay])
  })
})
