import { describe, expect, it } from 'vitest'
import type { ServiceClient } from '@/lib/supabase/service'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { promoteOrphanSongs, reconcileMainMvs, reconcileMvs, type MvRow } from './mv-reconcile'

// Titres RÉELS de la base, relevés le 2026-12-23.
const mv = (id: string, title: string, day: string, groupName: string, sourceId = 's1'): MvRow => ({
  id,
  title,
  startAt: `${day}T09:00:00+00:00`,
  sourceId,
  groupName,
})

describe('la même chanson, une fois en coréen et une fois traduite', () => {
  const korean = mv('ko', '베스티(BESTie) - 두근두근 M/V', '2013-07-12', 'BESTie')
  const translated = mv('en', '[MV] BESTie(베스티) _ Pitapat(두근두근)', '2013-07-12', 'BESTie')

  it('n’a qu’une vignette, celle qui se lit partout', () => {
    expect(reconcileMainMvs([korean, translated])).toEqual([
      { id: 'ko', patch: { mv_kind: 'other_version' } },
    ])
    expect(reconcileMainMvs([{ ...korean, sourceId: 'label' }, translated])).toEqual([
      { id: 'ko', patch: { hidden: true } },
    ])
  })

  it('et ne redevient pas principale le lendemain', () => {
    expect(promoteOrphanSongs([translated], [korean])).toEqual([])
  })

  it('mais pas deux chansons du même album, ni une reprise des années après', () => {
    const other = mv('b', '[MV] BESTie(베스티) _ Love Options(연애의 조건)', '2013-07-12', 'BESTie')
    expect(reconcileMainMvs([korean, other])).toEqual([])
    const later = { ...translated, startAt: '2016-07-12T09:00:00+00:00' }
    expect(reconcileMainMvs([korean, later])).toEqual([])
  })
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

  it('garde deux clips distincts : remake lointain, autre chanson', () => {
    expect(
      reconcileMainMvs([
        mv('a', "aespa 'Dreams Come True' MV", '2021-12-20', 'aespa'),
        mv('b', "aespa 'Dreams Come True' MV", '2024-02-01', 'aespa', 's2'),
        mv('c', "aespa 'Savage' MV", '2021-10-05', 'aespa'),
      ]),
    ).toEqual([])
  })

  it('range la même chanson refaite avec un invité, en vertical ou au format selfie', () => {
    expect(
      reconcileMainMvs([
        mv('idol', "BTS (방탄소년단) 'IDOL' Official MV", '2018-08-24', 'BTS'),
        mv('nicki', "BTS 'IDOL (Feat. Nicki Minaj)' Official MV", '2018-09-06', 'BTS'),
        mv('derre', '비비 (BIBI) - 데레 (Derre) Official M/V', '2024-11-14', 'BIBI'),
        mv('vertical', '비비(BIBI) - 데레(Derre) Vertical M/V', '2024-11-14', 'BIBI'),
        mv('gang', "MCND 'TOP GANG' M/V", '2020-01-02', 'MCND'),
        mv('selfie', "MCND 'TOP GANG(티오피 갱)' Selfie MV", '2019-12-31', 'MCND'),
        mv('jp', "iKON - 'Dive -JP Ver.-' M/V", '2022-06-29', 'iKON'),
        mv('dive', "iKON - '뛰어들게(Dive)' M/V", '2020-02-06', 'iKON'),
      ]).map((fix) => fix.id),
    ).toEqual(['nicki', 'vertical', 'selfie', 'jp'])
  })

  it('entre le clip coréen et le chinois du même jour, garde le coréen', () => {
    expect(
      reconcileMainMvs([
        mv('zh', "EXO 엑소 '宣告 (Love Shot)' MV", '2018-12-13', 'EXO'),
        mv('ko', "EXO 엑소 'Love Shot' MV", '2018-12-13', 'EXO'),
      ]),
    ).toEqual([{ id: 'zh', patch: { mv_kind: 'other_version' } }])
  })

  it('une performance n’est jamais un clip, même sans MV', () => {
    expect(
      reconcileMainMvs([
        mv('a', "KISS OF LIFE 'Painting' Performance Video", '2026-10-01', 'KISS OF LIFE'),
        mv('b', "KISS OF LIFE 'Painting' Special Video", '2026-10-03', 'KISS OF LIFE'),
      ]),
    ).toEqual([
      { id: 'a', patch: { mv_kind: 'performance' } },
      { id: 'b', patch: { mv_kind: 'performance' } },
    ])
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

  it('range les remix sous l’original, même des mois après', () => {
    expect(
      reconcileMainMvs([
        mv('mv', "aespa 에스파 'Next Level' MV", '2021-05-17', 'aespa'),
        mv('rmx', "aespa 에스파 'Next Level (Habstrakt Remix)' MV", '2021-09-14', 'aespa'),
      ]),
    ).toEqual([{ id: 'rmx', patch: { mv_kind: 'other_version' } }])
  })

  it('range un second montage du même clip', () => {
    expect(
      reconcileMainMvs([
        mv('mv', "ENHYPEN (엔하이픈) 'I Want You' Official MV", '2026-11-13', 'ENHYPEN'),
        mv('fan', "ENHYPEN (엔하이픈) 'I Want You' MV (for ENGENE)", '2026-12-07', 'ENHYPEN'),
      ]),
    ).toEqual([{ id: 'fan', patch: { mv_kind: 'other_version' } }])
  })

  it('ne confond pas deux reprises de danse', () => {
    expect(
      reconcileMainMvs([
        mv(
          'a',
          '[ENHYPEN - No Doubt] AmbiO(엠비오) ver. | Dance Performance',
          '2025-12-15',
          'AmbiO',
        ),
        mv('b', '[RIIZE - Boom Boom Bass] AmbiO(엠비오) ver. | Dance', '2025-12-22', 'AmbiO'),
      ]),
    ).toEqual([])
  })
})

describe('promoteOrphanSongs', () => {
  const kr = mv('kr', "NCT 127 엔시티 127 'Regular (Korean Ver.)' MV", '2018-10-11', 'NCT 127')
  const en = mv('en', "NCT 127 엔시티 127 'Regular (English Ver.)' MV", '2018-10-08', 'NCT 127')

  it('une chanson sans clip principal retrouve sa version coréenne', () => {
    expect(promoteOrphanSongs([], [en, kr])).toEqual([{ id: 'kr', patch: { mv_kind: 'main' } }])
  })

  it('ne touche à rien si le clip principal existe, featuring compris', () => {
    const main = mv('m', 'TWICE "Strategy (feat. Megan Thee Stallion)" M/V', '2024-12-06', 'TWICE')
    const ver = mv('v', 'TWICE “Strategy” M/V (TWICE-TRATEGY ver.)', '2024-12-08', 'TWICE')
    expect(promoteOrphanSongs([main], [ver])).toEqual([])
  })

  // « RETRY » de 13Found passait d'un rangement à l'autre à chaque passage.
  it('ni à partir d’un visualizer', () => {
    const only = mv('v', '[M/V] 13Found ‘RETRY’ Visualizer', '2024-11-13', '13Found')
    expect(promoteOrphanSongs([], [only])).toEqual([])
  })

  it('n’invente pas un clip à partir d’une danse', () => {
    const perf = mv(
      'p',
      "TRI.BE 'WE ARE YOUNG' Performance Video (Newtro Ver.)",
      '2023-02-22',
      'TRI.BE',
    )
    expect(promoteOrphanSongs([], [perf])).toEqual([])
  })
})

describe('reconcileMvs', () => {
  it('dit qui signe chaque clip, et corrige un nom qui ne tient plus', async () => {
    const clip = (id: string, title: string, singers: string | null) => ({
      id,
      group_id: 'aespa',
      type: 'mv',
      mv_kind: 'main',
      hidden: false,
      source_id: 's1',
      start_at: '2026-10-30T09:00:00+00:00',
      title,
      singers,
      groups: { name: 'aespa' },
    })
    const tables = {
      events: [
        clip('solo', "aespa GISELLE 에스파 지젤 'Love Riot' MV", null),
        clip('groupe', "aespa 에스파 'Whiplash' MV", 'Karina'),
        clip('su', "aespa KARINA 에스파 카리나 'UP' MV", 'Karina'),
        clip('unité', "aespa Duo 'Deux' MV", null),
      ],
      groups: [
        { id: 'duo', name: 'aespa Duo', name_aliases: [], part_of: 'aespa' },
        { id: 'loin', name: 'Whiplash', name_aliases: [], part_of: 'autre' },
      ],
      members: [
        { id: '1', group_id: 'aespa', stage_name: 'Karina', other_names: null },
        { id: '2', group_id: 'aespa', stage_name: 'Giselle', other_names: null },
        { id: '3', group_id: 'autre', stage_name: 'Whiplash', other_names: null },
      ],
    }
    const fixed = await reconcileMvs(fakeDb(tables) as unknown as ServiceClient)
    expect(tables.events.map(({ singers }) => singers)).toEqual([
      'Giselle',
      null,
      'Karina',
      'aespa Duo',
    ])
    expect(fixed).toBe(3)
  })
})
