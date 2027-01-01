import { describe, expect, it } from 'vitest'
import { fakeDb, type Row } from '../../../../tests/helpers/fake-db'
import { dropPreempted, recordBreaks } from './preemptions'
import type { ParsedLineup } from './types'

const lineup = (show: ParsedLineup['show'], startAtIso: string, undated = false): ParsedLineup => ({
  show,
  episodeNumber: null,
  startAtIso,
  isHighlight: false,
  undated,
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
      [{ show_title: 'M Countdown', kst_day: '2026-12-24', source_url: null }],
    )
    expect(kept).toEqual([otherShow, otherDay])
  })

  it('une pause lue sur Wikipedia ou chez un fan cède devant un programme daté', () => {
    const pause = (source_url: string) => [
      { show_title: 'M Countdown', kst_day: '2026-10-29', source_url },
    ]
    const dated = lineup('m-countdown', '2026-10-29T09:00:00.000Z')
    const undated = lineup('m-countdown', '2026-10-29T09:00:00.000Z', true)
    for (const url of ['https://en.wikipedia.org/wiki/X', 'https://liveshowupdates.carrd.co/'])
      expect(dropPreempted([dated, undated], pause(url))).toEqual([dated])
    // Le diffuseur, lui, a le dernier mot.
    expect(dropPreempted([dated], pause('https://schedule.imbc.com/?date=20261029'))).toEqual([])
  })
})

describe('recordBreaks', () => {
  const sourceUrl = 'https://liveshowupdates.carrd.co/'
  const record = async (episodes: Row[], ...breaks: [string, string][]) => {
    const db = { show_episodes: episodes, show_preemptions: [] as Row[] }
    await recordBreaks(
      fakeDb(db),
      breaks.map(([showTitle, kstDay]) => ({ showTitle, kstDay, sourceUrl })),
      '2026-12-10',
    )
    return db.show_preemptions.map((p) => `${p.show_title} ${p.kst_day}`)
  }

  it('garde les jours à venir où l’émission passe d’habitude', async () => {
    expect(
      await record(
        [],
        ['Inkigayo', '2026-12-06'], // déjà passé
        ['Inkigayo', '2026-12-11'], // un vendredi : faute de frappe
        ['Inkigayo', '2026-12-20'],
        ['The Show', '2026-12-15'], // pas de jour fixe
      ),
    ).toEqual(['Inkigayo 2026-12-20'])
  })

  it('ne contredit pas un épisode déjà connu', async () => {
    const known = [{ show_title: 'Inkigayo', kst_day: '2026-12-20' }]
    expect(await record(known, ['Inkigayo', '2026-12-20'], ['Inkigayo', '2026-12-27'])).toEqual([
      'Inkigayo 2026-12-27',
    ])
  })
})
