import { describe, expect, it } from 'vitest'
import { showsPerson, withoutOwnPortrait, type RosterMember } from './portraits'

const fandom = (file: string) =>
  `https://static.wikia.nocookie.net/kpop/images/a/ab/${file}/revision/latest?cb=2026`
const person = (stage_name: string, real_name: string | null = null) => ({ stage_name, real_name })

describe('showsPerson : le nom du fichier dit qui est sur la photo', () => {
  const blackpink = ['Jennie', 'Jisoo', 'Lisa'].map((name) => person(name))

  it('refuse la photo de Jennie sur la fiche de Rosé', () => {
    const file = fandom('BLACKPINK_Jennie_Deadline_concept_photo_2.png')
    expect(showsPerson(file, person('Rose', 'Roseanne Park'), blackpink)).toBe(false)
  })

  it('refuse une photo de groupe, un logo, une pochette', () => {
    for (const file of [
      'SF9_About_Love_group_concept_photo_2.png',
      'Fantasy_Boys_show_logo.png',
      'VICTON_Voice_cover_art.png',
      'StelLive_all_members_artwork.png',
    ])
      expect(showsPerson(fandom(file), person('Soul'), [])).toBe(false)
  })

  it('reconnaît un nom écrit autrement', () => {
    const cases: [string, string, string | null][] = [
      ['WEi_Kim_Dong_Han_Wonderland.png', 'Donghan', 'Kim Donghan'],
      ['MADEIN_Yeseo_Forever.png', 'Kang, Ye-seo', null],
      ['BTS_V_Arirang_concept_photo_1.png', 'V', 'Kim Taehyung'],
      ['CLOSE_YOUR_EYES_Jeon_Min_Wook_Overexposed.png', 'J-MIN', 'Jeon Min Wook'],
      ['TripleS_JiWoo_%27Love%26Pop%27_Pt.1.png', 'Jiwoo', null],
    ]
    for (const [file, stage, real] of cases)
      expect(showsPerson(fandom(file), person(stage, real), [person('Jeon Min Wook')])).toBe(true)
  })

  it('ne refuse pas sans preuve : un nouveau nom de scène n’accuse personne', () => {
    const file = fandom('Picheolin_Gilboard_concept_photo_11.png')
    expect(showsPerson(file, person('Dino', 'Lee Chan'), [person('Mingyu')])).toBe(true)
  })
})

describe('withoutOwnPortrait', () => {
  let id = 0
  const member = (over: Partial<RosterMember>): RosterMember => ({
    id: String(++id),
    group_id: 'loossemble',
    stage_name: '',
    real_name: null,
    birthday: null,
    canonical_id: null,
    photo_url: 'https://x/p.webp',
    photo_source_key: null,
    photo_credit: null,
    groups: { slug: 'loossemble', links: {} },
    ...over,
  })
  const names = (roster: RosterMember[]) => withoutOwnPortrait(roster).map((m) => m.stage_name)

  it('Hyunjin garde sa photo, Hyeju et ViVi qui portaient la même la rendent', () => {
    const key = fandom('LATENCY_HyunJin_Late_concept_photo_2.png')
    const roster = ['Hyunjin', 'Hyeju', 'Vivi'].map((stage_name) =>
      member({ stage_name, photo_source_key: key }),
    )
    expect(names(roster)).toEqual(['Hyeju', 'Vivi'])
  })

  it('une image sans nom, portée par deux personnes, n’est à personne', () => {
    const key = fandom('For_The_More_End_of_the_Film_concept_art.png')
    const roster = ['Nidi', 'Ssun'].map((stage_name) =>
      member({ stage_name, photo_source_key: key }),
    )
    expect(names(roster)).toEqual(['Nidi', 'Ssun'])
  })

  it('la même personne dans deux groupes peut porter la même photo', () => {
    const key = fandom('Doyoung_Promise_concept_photo_6.png')
    const main = member({ stage_name: 'Doyoung', photo_source_key: key })
    const unit = member({
      stage_name: 'DY',
      canonical_id: main.id,
      group_id: 'u',
      photo_source_key: key,
    })
    expect(names([main, unit])).toEqual([])
  })

  it('ne touche jamais à une photo choisie à la main', () => {
    expect(names([member({ stage_name: 'A', photo_source_key: 'admin' })])).toEqual([])
  })
})
