import { describe, expect, it } from 'vitest'
import { rateDebut, rateLineup, withoutTwins } from './queue'

const debut = (payload: object) =>
  rateDebut({ id: '1', page_title: 'Page', payload, detected_at: '2026-10-11T00:00:00Z' })
const lineup = (audience: object | null) =>
  rateLineup({
    name_norm: 'teentop',
    display_name: 'TEEN TOP',
    shows: ['music-core', 'inkigayo'],
    last_seen: '2026-11-04T00:00:00Z',
    audience,
  })

describe('la file des artistes à ajouter', () => {
  it('une audience qui monte passe devant, et dit de combien', () => {
    const { stands, row } = debut({
      name: 'A2O LITE',
      ytVerified: { channelId: 'UC1', subs: 1_340 },
      audience: { subs: 6_700, readAt: '2026-10-20' },
    })
    expect(stands).toBe(true)
    expect(row.facts).toMatch(/^6\s700 abonnés YouTube · \+400 % depuis le 11 oct\. 2026$/u)
  })

  it('peu suivi et stable : en réserve, jamais écarté', () => {
    const { stands, row } = debut({ name: 'Petit groupe', members: ['A', 'B'] })
    expect(stands).toBe(false)
    expect(row).toMatchObject({ name: 'Petit groupe', facts: '2 membres' })
  })

  it('une fiche sans nom garde le titre de sa page', () => {
    expect(debut({ reason: 'no-infobox' }).row.name).toBe('Page')
  })

  it('vu à la télé, pas encore lu par le robot : montré', () => {
    expect(lineup(null).stands).toBe(true)
  })

  it('vu à la télé : l’audience décide, et la fiche Fandom est à un clic', () => {
    const known = lineup({
      name: 'Teen Top',
      fandomUrl: 'https://f/Teen_Top',
      subs: 900_000,
      fans: 0,
    })
    expect(known.stands).toBe(true)
    expect(known.row.link).toBe('https://f/Teen_Top')
    const unknown = lineup({ name: null, fandomUrl: null, subs: 0, fans: 0 })
    expect(unknown.stands).toBe(false)
    expect(unknown.row.facts).toContain('sans fiche Fandom')
  })
})

describe('un artiste, une ligne', () => {
  const twin = (payload: object) => debut({ name: 'Teen Top', ...payload })

  it('dans les deux files à égalité : celle qui cite l’émission', () => {
    const once = withoutTwins([twin({})], [lineup({ subs: 0, fans: 0 })])
    expect(once.debuts).toEqual([])
    expect(once.lineup).toHaveLength(1)
  })

  it('une seule le met en avant : celle-là', () => {
    const rising = twin({ audience: { subs: 14_500, readAt: '2026-12-25' } })
    const once = withoutTwins([rising], [lineup({ subs: 0, fans: 0 })])
    expect(once.debuts).toEqual([rising])
    expect(once.lineup).toEqual([])
  })
})
