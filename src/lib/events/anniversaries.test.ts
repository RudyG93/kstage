import { describe, it, expect } from 'vitest'
import { generateAnniversaries } from './anniversaries'
import { kstDayKey } from './date'
import { eventHref } from './href'

const group = (over: Partial<Parameters<typeof generateAnniversaries>[0][number]> = {}) => ({
  id: 'g1',
  slug: 'aespa',
  artist_slug: null,
  name: 'aespa',
  color_hex: null,
  image_url: null,
  image_landscape: null,
  banner_url: null,
  debut_date: null,
  is_solo: false,
  ...over,
})

const member = (group_id: string, stage_name: string, birthday: string) => ({
  group_id,
  slug: stage_name.toLowerCase(),
  stage_name,
  birthday,
  photo_url: `https://img.test/${stage_name}.webp`,
})

describe('generateAnniversaries', () => {
  it('ne génère AUCUN event de debut anniversary même si debut_date est dans la fenêtre', () => {
    // Décision produit : on ne publie plus les anniversaires de debut.
    const res = generateAnniversaries([group({ debut_date: '2020-11-17' })], [], {
      todayKey: '2026-11-01',
      days: 30,
    })
    expect(res).toHaveLength(0)
  })

  it('birthday de soliste : son nom et son âge', () => {
    const res = generateAnniversaries(
      [group({ id: 's1', slug: 'iu', name: 'IU' })],
      [member('s1', 'IU', '1993-05-16')],
      { todayKey: '2026-05-10', days: 30 },
    )
    expect(res).toHaveLength(1)
    expect(res[0].title).toBe('IU — 33')
    expect(res[0].type).toBe('anniversary')
    expect(kstDayKey(res[0].start_at)).toBe('2026-05-16')
  })

  it('birthday de membre de groupe affiche stage_name + âge', () => {
    const res = generateAnniversaries(
      [group({ debut_date: null })],
      [member('g1', 'Karina', '2000-04-11')],
      { todayKey: '2026-04-01', days: 30 },
    )
    expect(res[0].title).toBe('Karina — 26')
    // La ligne porte son visage et mène à sa page, pas à celle du groupe.
    expect(res[0].photo_url).toContain('Karina')
    expect(eventHref(res[0])).toBe('/artists/karina')
  })

  it('exclut un birthday hors fenêtre', () => {
    const res = generateAnniversaries([group()], [member('g1', 'Karina', '2000-04-11')], {
      todayKey: '2026-11-01',
      days: 30,
    })
    expect(res).toHaveLength(0)
  })

  it("passe à l'année suivante si la date est déjà passée", () => {
    const res = generateAnniversaries([group()], [member('g1', 'Karina', '2000-01-05')], {
      todayKey: '2026-12-20',
      days: 30,
    })
    expect(res).toHaveLength(1)
    expect(kstDayKey(res[0].start_at)).toBe('2027-01-05')
    expect(res[0].title).toBe('Karina — 27')
  })

  it('dédup soliste+membre (Hwasa) : un seul anniv, version groupe préférée', () => {
    const res = generateAnniversaries(
      [
        group({ id: 'mmm', slug: 'mamamoo', name: 'MAMAMOO', is_solo: false }),
        group({ id: 'hw', slug: 'hwasa', name: 'Hwasa', is_solo: true }),
      ],
      [member('mmm', 'Hwasa', '1995-07-23'), member('hw', 'Hwasa', '1995-07-23')],
      { todayKey: '2026-07-01', days: 60 },
    )
    expect(res).toHaveLength(1)
    // Row du groupe non-solo gardée → « Hwasa — 31 » (« MAMAMOO » dit plus que son propre nom).
    expect(res[0].title).toBe('Hwasa — 31')
    expect(res[0].groups.slug).toBe('mamamoo')
  })

  it('la ligne mène droit à sa page de soliste, pas à sa fiche de groupe', () => {
    const inGroup = member('bp', 'Jisoo', '1995-01-03')
    const [jisoo] = generateAnniversaries(
      [group({ id: 'bp', slug: 'blackpink', name: 'Blackpink' })],
      [{ ...inGroup, slug: 'blackpink-jisoo', canonical_id: 'x', canonical: { slug: 'jisoo' } }],
      { todayKey: '2027-01-01', days: 30 },
    )
    expect(eventHref(jisoo)).toBe('/artists/jisoo')
  })

  it('une seule personne sous deux noms : YYJ, chez NND et chez hrtz.wav', () => {
    const res = generateAnniversaries(
      [group({ id: 'nnd', name: 'NND' }), group({ id: 'hrtz', name: 'hrtz.wav' })],
      [
        { ...member('nnd', 'YoungJun', '2000-03-21'), id: 'a', canonical_id: 'b' },
        { ...member('hrtz', 'Youn Young Jun', '2000-03-21'), id: 'b' },
      ],
      { todayKey: '2027-03-10', days: 30 },
    )
    expect(res.map(({ title }) => title)).toEqual(['Youn Young Jun — 27'])
  })

  it('Kaede est de tripleS, quel que soit le nombre de ses sous-unités', () => {
    const kaede = member('triples', 'Kaede', '2005-12-20')
    const inUnit = (id: string) => ({ ...member(id, 'Kaede', '2005-12-20'), canonical_id: 'k' })
    const res = generateAnniversaries(
      ['moon', 'triples', 'aria'].map((id) => group({ id, slug: id, name: id })),
      [inUnit('moon'), kaede, inUnit('aria')],
      { todayKey: '2026-12-01', days: 60 },
    )
    expect(res.map((e) => e.groups.slug)).toEqual(['triples'])
  })
})
