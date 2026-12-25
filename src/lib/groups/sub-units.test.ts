import { describe, expect, it } from 'vitest'
import { mainGroups } from './sub-units'

const people = (group: string, ids: string[], status = 'active') =>
  ids.map((person) => ({ id: `${group}-${person}`, group_id: group, canonical_id: person, status }))

const link = (...rows: ReturnType<typeof people>[]) => {
  const members = rows.flat()
  return Object.fromEntries(mainGroups(new Set(members.map((m) => m.group_id)), members))
}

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

  it('choisit le plus grand quand deux groupes conviennent', () => {
    expect(
      link(TRIPLES, people('Trio', ['mayu', 'lynn', 'joobin']), people('Duo', ['mayu', 'lynn'])),
    ).toEqual({
      Trio: 'tripleS',
      Duo: 'tripleS',
    })
  })
})
