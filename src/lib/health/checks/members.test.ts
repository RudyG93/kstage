import { describe, expect, it } from 'vitest'
import type { HealthContext } from './context'
import { findDuplicatePersonCandidates, peopleHiddenBySolo, type MemberRow } from './members'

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

describe('peopleHiddenBySolo', () => {
  const group = (id: string, image_url: string | null) => ({ id, name: id, image_url })
  const context = (soloImage: string | null) =>
    ({
      members: [
        { id: 'm', stage_name: 'Lee Know', group_id: 'skz', canonical_id: 's' },
        { id: 's', stage_name: 'Lee Know', group_id: 'solo', canonical_id: null },
      ],
      groupById: new Map([
        ['skz', group('Stray Kids', 'https://x/skz.webp')],
        ['solo', group('Lee Know', soloImage)],
      ]),
    }) as unknown as HealthContext

  it('signale une personne cachée par sa fiche solo sans image', () => {
    const [check] = peopleHiddenBySolo(context(null))
    expect(check).toMatchObject({ count: 1, sample: ['Lee Know (Stray Kids)'] })
    expect(peopleHiddenBySolo(context('https://x/lk.webp'))[0].count).toBe(0)
  })
})
