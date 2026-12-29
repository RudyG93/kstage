import { describe, expect, it } from 'vitest'
import { findMissingEpisodes, findNumberingConflicts, isOfSomeoneElse } from './episodes'

describe('findNumberingConflicts', () => {
  it('flagge le cas reel Music Bank #1294/#1295 (5 episodes entre)', () => {
    const eps = [
      { show_title: 'Music Bank', kst_day: '2026-06-05', episode_number: 1294 },
      { show_title: 'Music Bank', kst_day: '2026-06-12', episode_number: null },
      { show_title: 'Music Bank', kst_day: '2026-06-19', episode_number: null },
      { show_title: 'Music Bank', kst_day: '2026-06-26', episode_number: null },
      { show_title: 'Music Bank', kst_day: '2026-07-03', episode_number: null },
      { show_title: 'Music Bank', kst_day: '2026-07-10', episode_number: null },
      { show_title: 'Music Bank', kst_day: '2026-07-17', episode_number: 1295 },
    ]
    const conflicts = findNumberingConflicts(eps)
    expect(conflicts).toHaveLength(1)
    expect(conflicts[0]).toContain('#1294')
    expect(conflicts[0]).toContain('attendu 6')
  })

  it('accepte une sequence hebdo coherente', () => {
    const eps = [
      { show_title: 'Inkigayo', kst_day: '2026-07-05', episode_number: 1316 },
      { show_title: 'Inkigayo', kst_day: '2026-07-12', episode_number: 1317 },
      { show_title: 'Inkigayo', kst_day: '2026-07-19', episode_number: 1318 },
    ]
    expect(findNumberingConflicts(eps)).toHaveLength(0)
  })

  it('accepte des numeros seuls (rien a comparer) et des shows melanges', () => {
    const eps = [
      { show_title: 'The Show', kst_day: '2026-07-14', episode_number: 400 },
      { show_title: 'M Countdown', kst_day: '2026-07-09', episode_number: null },
    ]
    expect(findNumberingConflicts(eps)).toHaveLength(0)
  })
})

describe('findMissingEpisodes', () => {
  const slots = [{ showTitle: 'Inkigayo', weekday: 0 }]

  it("ne signale rien quand les numéros sont consécutifs, même à 14 jours d'écart", () => {
    // Cas réel : Inkigayo #1317 (28/06) puis #1318 (12/07) — le 05/07 n'a
    // jamais été diffusé, ce n'est pas un trou de collecte.
    expect(
      findMissingEpisodes(
        [
          { show_title: 'Inkigayo', kst_day: '2026-06-28', episode_number: 1317 },
          { show_title: 'Inkigayo', kst_day: '2026-07-12', episode_number: 1318 },
        ],
        new Set(),
        slots,
        '2026-06-01',
        '2026-08-21',
      ),
    ).toEqual([])
  })

  it('signale le créneau situé dans un saut de numérotation', () => {
    // M Countdown #936 (09/07) → #938 (23/07) : l'épisode #937 du 16/07 manque.
    expect(
      findMissingEpisodes(
        [
          { show_title: 'M Countdown', kst_day: '2026-07-09', episode_number: 936 },
          { show_title: 'M Countdown', kst_day: '2026-07-23', episode_number: 938 },
        ],
        new Set(),
        [{ showTitle: 'M Countdown', weekday: 4 }],
        '2026-06-01',
        '2026-08-21',
      ),
    ).toEqual(['M Countdown — 2026-07-16 (entre #936 et #938)'])
  })

  it('ne compte pas un jour préempté (결방)', () => {
    expect(
      findMissingEpisodes(
        [
          { show_title: 'Inkigayo', kst_day: '2026-08-02', episode_number: 1320 },
          { show_title: 'Inkigayo', kst_day: '2026-08-16', episode_number: 1322 },
        ],
        new Set(['Inkigayo|2026-08-09']),
        slots,
        '2026-06-01',
        '2026-08-21',
      ),
    ).toEqual([])
  })
})

describe('findNumberingConflicts (contradictions seules)', () => {
  it('signale un numéro identique deux semaines de suite', () => {
    const out = findNumberingConflicts([
      { show_title: 'The Show', kst_day: '2026-08-11', episode_number: 397 },
      { show_title: 'The Show', kst_day: '2026-08-18', episode_number: 397 },
    ])
    expect(out).toHaveLength(1)
    expect(out[0]).toContain('identique ou en recul')
  })

  it('ne signale PAS un simple trou de collecte (delta trop grand)', () => {
    // #930 puis #933 sans épisode entre : deux semaines manquent en base —
    // c'est le sujet de findMissingEpisodes, pas une numérotation fausse.
    expect(
      findNumberingConflicts([
        { show_title: 'M Countdown', kst_day: '2026-05-28', episode_number: 930 },
        { show_title: 'M Countdown', kst_day: '2026-06-18', episode_number: 933 },
      ]),
    ).toEqual([])
  })

  it('signale un saut trop court pour les épisodes intercalés', () => {
    const out = findNumberingConflicts([
      { show_title: 'Inkigayo', kst_day: '2026-07-05', episode_number: 1317 },
      { show_title: 'Inkigayo', kst_day: '2026-07-12', episode_number: 1318 },
      { show_title: 'Inkigayo', kst_day: '2026-07-19', episode_number: 1319 },
      { show_title: 'Inkigayo', kst_day: '2026-07-26', episode_number: 1319 },
    ])
    expect(out).toHaveLength(1)
  })
})

it('isOfSomeoneElse : la vidéo du passage doit nommer l’artiste', () => {
  const jin = { name: 'Jin', name_aliases: null, is_solo: true }
  expect(isOfSomeoneElse('PARK WOO JIN (박우진) - STAMINA | Show! MusicCore', jin)).toBe(true)
  expect(isOfSomeoneElse('JIN (진) - Running Wild | Show! MusicCore', jin)).toBe(false)
  const btob = { name: 'BtoB', name_aliases: ['비투비'], is_solo: false }
  expect(isOfSomeoneElse('너 없인 안 된다 (원곡: 비투비) – Play.List [THE SHOW]', btob)).toBe(true)
})
