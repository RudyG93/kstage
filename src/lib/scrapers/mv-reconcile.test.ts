import { describe, expect, it } from 'vitest'
import { reconcileMainMvs, type MainMv } from './mv-reconcile'

// Titres RÉELS de la base, relevés le 2026-12-23.
const mv = (
  id: string,
  title: string,
  day: string,
  groupName: string,
  sourceId = 's1',
): MainMv => ({
  id,
  title,
  startAt: `${day}T09:00:00+00:00`,
  sourceId,
  groupName,
})

describe('reconcileMainMvs', () => {
  it('range la Performance Video sous le MV, même publiée avant lui', () => {
    expect(
      reconcileMainMvs([
        mv('perf', 'KAVE  - You (Performance Video)', '2026-10-01', 'KAVE'),
        mv('mv', 'KAVE - You M/V', '2026-10-02', 'KAVE'),
      ]),
    ).toEqual([{ id: 'perf', patch: { mv_kind: 'performance' } }])
  })

  it('masque le même clip reposté par le label', () => {
    expect(
      reconcileMainMvs([
        mv('groupe', "김지웅 KIM JI WOONG - 'NOISE' MV", '2026-11-20', 'Kim Ji Woong', 's1'),
        mv(
          'label',
          '김지웅(KIM JI WOONG) (ZEROBASEONE) - NOISE MV',
          '2026-11-20',
          'Kim Ji Woong',
          's2',
        ),
      ]),
    ).toEqual([{ id: 'label', patch: { hidden: true } }])
  })

  it('garde deux clips distincts : remake lointain, featuring, autre chanson', () => {
    expect(
      reconcileMainMvs([
        mv('a', "BTS (방탄소년단) 'IDOL' Official MV", '2018-08-24', 'BTS'),
        mv(
          'b',
          "BTS (방탄소년단) 'IDOL (Feat. Nicki Minaj)' Official MV",
          '2018-09-06',
          'BTS',
          's2',
        ),
        mv('c', "BTS (방탄소년단) 'Dynamite' Official MV", '2018-08-24', 'BTS'),
      ]),
    ).toEqual([])
  })

  it('garde une Performance Video quand la chanson n’a pas de MV', () => {
    expect(
      reconcileMainMvs([
        mv('a', "KISS OF LIFE 'Painting' Performance Video", '2026-10-01', 'KISS OF LIFE'),
        mv('b', "KISS OF LIFE 'Painting' Special Video", '2026-10-03', 'KISS OF LIFE'),
      ]),
    ).toEqual([])
  })

  it('range une version japonaise sortie la même semaine', () => {
    expect(
      reconcileMainMvs([
        mv('mv', 'idntt 아이덴티티 ‘Kids Return’ Official MV', '2026-07-01', 'idntt'),
        mv(
          'jp',
          'idntt アイデンティティ ‘Kids Return’ Japanese Ver. Official MV',
          '2026-07-04',
          'idntt',
        ),
      ]),
    ).toEqual([{ id: 'jp', patch: { mv_kind: 'other_version' } }])
  })
})
