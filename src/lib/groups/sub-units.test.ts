import { describe, expect, it } from 'vitest'
import { mainGroups } from './sub-units'

const people = (group: string, ids: string[], status = 'active') =>
  ids.map((person) => ({ id: `${group}-${person}`, group_id: group, canonical_id: person, status }))

type Known = Parameters<typeof mainGroups>[0][number]
const linkWith = (known: Partial<Known>[], ...rows: ReturnType<typeof people>[]) => {
  const members = rows.flat()
  const groups = [...new Set(members.map((m) => m.group_id))].map((id) => ({
    id,
    part_of: null,
    disbanded_on: null,
    on_hiatus: false,
    ...known.find((group) => group.id === id),
  }))
  return Object.fromEntries(mainGroups(groups, members))
}
const link = (...rows: ReturnType<typeof people>[]) => linkWith([], ...rows)

const TRIPLES = people('tripleS', ['xinyu', 'yooyeon', 'mayu', 'lynn', 'joobin'])

describe('mainGroups', () => {
  it('rattache une sous-unité au groupe qui contient tous ses membres', () => {
    expect(link(TRIPLES, people('Aria', ['mayu', 'lynn']))).toEqual({ Aria: 'tripleS' })
  })

  it('laisse à part un groupe dont un seul membre vient d’ailleurs', () => {
    expect(link(TRIPLES, people('Projet', ['mayu', 'lynn', 'karin']))).toEqual({})
  })

  it('ne tient pas compte des membres partis', () => {
    const left = [...TRIPLES, ...people('tripleS', ['kaede'], 'former')]
    expect(link(left, people('Duo', ['mayu', 'kaede']))).toEqual({})
    expect(
      link(TRIPLES, people('Duo', ['mayu', 'lynn']), people('Duo', ['karin'], 'former')),
    ).toEqual({
      Duo: 'tripleS',
    })
  })

  it('un même effectif n’est pas une sous-unité, un soliste non plus', () => {
    expect(link(TRIPLES, people('Copie', ['xinyu', 'yooyeon', 'mayu', 'lynn', 'joobin']))).toEqual(
      {},
    )
    expect(link(TRIPLES, people('Solo', ['mayu']))).toEqual({})
  })

  it('VIVIZ n’est pas une sous-unité de GFRIEND, qui ne chante plus', () => {
    const gfriend = people('GFRIEND', ['sowon', 'yerin', 'eunha', 'yuju', 'sinb', 'umji'])
    const viviz = people('VIVIZ', ['eunha', 'sinb', 'umji'])
    for (const over of [{ on_hiatus: true }, { disbanded_on: '2021-05-22' }])
      expect(linkWith([{ id: 'GFRIEND', ...over }], gfriend, viviz)).toEqual({})
    expect(link(gfriend, viviz)).toEqual({ VIVIZ: 'GFRIEND' })
  })

  it('son groupe est noté : il compte, même s’il ne chante plus', () => {
    const loona = people('LOONA', ['kimlip', 'jinsoul', 'choerry', 'heejin'])
    const oec = people('ODD EYE CIRCLE', ['kimlip', 'jinsoul', 'choerry'])
    const artms = people('ARTMS', ['kimlip', 'jinsoul', 'choerry', 'haseul'])
    const known = [
      { id: 'LOONA', on_hiatus: true },
      { id: 'ODD EYE CIRCLE', part_of: 'LOONA' },
    ]
    expect(linkWith(known, loona, oec, artms)).toEqual({ 'ODD EYE CIRCLE': 'LOONA' })
  })

  it('choisit le plus grand quand deux groupes conviennent', () => {
    expect(
      link(TRIPLES, people('Trio', ['mayu', 'lynn', 'joobin']), people('Duo', ['mayu', 'lynn'])),
    ).toEqual({
      Trio: 'tripleS',
      Duo: 'tripleS',
    })
  })
})
