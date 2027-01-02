import { describe, expect, it } from 'vitest'
import { fakeDb } from '../../../../tests/helpers/fake-db'
import type { HealthContext } from './context'
import {
  disputedBirthdays,
  disputedDebuts,
  findDuplicatePersonCandidates,
  linkedStrangers,
  misplacedPages,
  type MemberRow,
} from './members'

const base: Omit<MemberRow, 'id' | 'slug' | 'stage_name' | 'group_id' | 'group_name'> = {
  real_name: null,
  birthday: null,
  canonical_id: null,
}

describe('findDuplicatePersonCandidates', () => {
  it('detecte le cas reel SuA Dreamcatcher/UAU (birthday + stage name, real_name null cote UAU)', () => {
    const rows: MemberRow[] = [
      {
        ...base,
        id: '1',
        slug: 'dreamcatcher-sua',
        stage_name: 'Sua',
        real_name: 'Kim Bora',
        birthday: '1994-08-10',
        group_id: 'g1',
        group_name: 'Dreamcatcher',
      },
      {
        ...base,
        id: '2',
        slug: 'uau-sua',
        stage_name: 'SuA',
        birthday: '1994-08-10',
        group_id: 'g2',
        group_name: 'UAU',
      },
    ]
    const dups = findDuplicatePersonCandidates(rows)
    expect(dups).toHaveLength(1)
    expect(dups[0]).toContain('dreamcatcher-sua')
    expect(dups[0]).toContain('uau-sua')
  })

  it('ne lie JAMAIS sur le stage name seul (Sua MW:MEU ≠ Moon Sua Billlie)', () => {
    const rows: MemberRow[] = [
      {
        ...base,
        id: '1',
        slug: 'mw-meu-sua',
        stage_name: 'Sua',
        group_id: 'g1',
        group_name: 'MW:MEU',
      },
      {
        ...base,
        id: '2',
        slug: 'billlie-moon-sua',
        stage_name: 'Moon Sua',
        group_id: 'g2',
        group_name: 'Billlie',
      },
      {
        ...base,
        id: '3',
        slug: 'dreamcatcher-sua',
        stage_name: 'Sua',
        birthday: '1994-08-10',
        group_id: 'g3',
        group_name: 'Dreamcatcher',
      },
    ]
    expect(findDuplicatePersonCandidates(rows)).toHaveLength(0)
  })

  it('detecte par real_name egal meme si les stage names different', () => {
    const rows: MemberRow[] = [
      {
        ...base,
        id: '1',
        slug: 'a-karina',
        stage_name: 'Karina',
        real_name: 'Yu Ji-min',
        group_id: 'g1',
        group_name: 'A',
      },
      {
        ...base,
        id: '2',
        slug: 'b-jimin',
        stage_name: 'Jimin',
        real_name: 'Yu Jimin',
        group_id: 'g2',
        group_name: 'B',
      },
    ]
    // normalizeName gomme espaces/tirets : « Yu Ji-min » ≡ « Yu Jimin ».
    expect(findDuplicatePersonCandidates(rows)).toHaveLength(1)
  })

  it('ignore les paires deja canonical-liees et les memes groupes', () => {
    const rows: MemberRow[] = [
      {
        ...base,
        id: '1',
        slug: 'dreamcatcher-sua',
        stage_name: 'Sua',
        birthday: '1994-08-10',
        group_id: 'g1',
        group_name: 'Dreamcatcher',
      },
      {
        ...base,
        id: '2',
        slug: 'uau-sua',
        stage_name: 'SuA',
        birthday: '1994-08-10',
        canonical_id: '1',
        group_id: 'g2',
        group_name: 'UAU',
      },
    ]
    expect(findDuplicatePersonCandidates(rows)).toHaveLength(0)
  })
})

describe('misplacedPages', () => {
  const group = (name: string, more = {}) => ({
    name,
    image_url: 'https://x/a.webp',
    is_solo: false,
    debut_date: '2020-01-01',
    disbanded_on: null,
    on_hiatus: false,
    ...more,
  })
  const check = (main: object, other: object) =>
    misplacedPages({
      members: [
        { id: 'a', stage_name: 'Lee Know', status: 'active', group_id: 'main', canonical_id: null },
        { id: 'b', stage_name: 'Lee Know', status: 'active', group_id: 'other', canonical_id: 'a' },
      ],
      groupById: new Map([
        ['main', main],
        ['other', other],
      ]),
    } as unknown as HealthContext)[0]

  it('signale une page sans image, ou restée dans un groupe séparé', () => {
    const skz = group('Stray Kids')
    expect(check(group('Lee Know', { is_solo: true, image_url: null }), skz)).toMatchObject({
      count: 1,
      sample: ['Lee Know (Lee Know → Stray Kids)'],
    })
    expect(check(group('IZ*ONE', { disbanded_on: '2021-04-29' }), skz).count).toBe(1)
    expect(check(group('Lee Know', { is_solo: true }), skz).count).toBe(0)
  })
})

it('disputedBirthdays : celle de Gunwook, jusqu’à ce qu’elle soit corrigée', async () => {
  const supabase = fakeDb({
    scrape_log: [
      {
        source: 'group_status',
        started_at: '2027-01-01T03:29:00Z',
        details: {
          disputed: [
            { id: 'gunwook', name: 'Gunwook', wiki: '2005-01-10' },
            { id: 'juyeon', name: 'Juyeon', wiki: '1998-01-15' },
          ],
        },
      },
    ],
  })
  const row = (id: string, stage_name: string, birthday: string) => ({
    ...base,
    id,
    stage_name,
    birthday,
    group_id: 'g',
  })
  const [check] = await disputedBirthdays({
    supabase,
    now: new Date('2027-01-02T00:00:00Z'),
    members: [row('gunwook', 'Gunwook', '2005-10-01'), row('juyeon', 'Juyeon', '1998-01-15')],
    groupById: new Map([['g', { name: 'ZEROBASEONE' }]]),
  } as unknown as HealthContext)
  expect(check.sample).toEqual(['Gunwook (ZEROBASEONE) : 2005-10-01, 2005-01-10 au wiki'])
})

it('disputedDebuts : le calendrier fêtait THE BOYZ le 31 décembre', async () => {
  const supabase = fakeDb({
    scrape_log: [
      {
        source: 'group_status',
        started_at: '2027-01-02T03:29:00Z',
        details: {
          disputedDebuts: [
            { id: 'theboyz', name: 'THE BOYZ', wiki: '2017-12-06' },
            { id: 'newjeans', name: 'NewJeans', wiki: '2022-07-22' },
          ],
        },
      },
    ],
  })
  const [check] = await disputedDebuts({
    supabase,
    now: new Date('2027-01-03T00:00:00Z'),
    groups: [
      { id: 'theboyz', name: 'THE BOYZ', debut_date: '2017-12-31' },
      { id: 'newjeans', name: 'NewJeans', debut_date: '2022-07-22' },
    ],
  } as unknown as HealthContext)
  expect(check.sample).toEqual(['THE BOYZ : 2017-12-31, 2017-12-06 au wiki'])
})

it('deux fiches reliées, nées à deux dates, sont deux personnes', () => {
  const seat = (id: string, group_id: string, birthday: string | null, canonical_id?: string) => ({
    id,
    stage_name: 'Takuto',
    group_id,
    birthday,
    canonical_id: canonical_id ?? null,
  })
  const context = (theirs: string | null) =>
    ({
      members: [seat('a', 'n-top', '2001-08-03'), seat('b', 'toz', theirs, 'a')],
      groupById: new Map([
        ['n-top', { name: 'N.TOP' }],
        ['toz', { name: 'TOZ' }],
      ]),
    }) as unknown as HealthContext
  expect(linkedStrangers(context('2007-11-13'))[0].sample).toEqual([
    'Takuto (TOZ) 2007-11-13 → Takuto (N.TOP) 2001-08-03',
  ])
  expect(linkedStrangers(context('2001-08-03'))[0].count).toBe(0)
  // Sans date, on ne sait pas.
  expect(linkedStrangers(context(null))[0].count).toBe(0)
})
