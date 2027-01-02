import { expect, it } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { homesOf, loadHomes } from './homes'

const seat = (id: string, home: string, canonical_id: string | null, is_solo = false) => ({
  id,
  group_id: home,
  canonical_id,
  groups: { name: home, is_solo },
})
const members = [
  seat('solo', 'Taeyong', null, true),
  seat('nct', 'NCT 127', 'solo'),
  seat('superm', 'SuperM', 'solo'),
  // Ten n'a pas sa page : sa fiche principale est chez WayV.
  seat('ten', 'WayV', null),
  seat('ten-superm', 'SuperM', 'ten'),
]

it('un soliste vient de ses groupes, un groupe ne vient d’aucun', async () => {
  expect(await loadHomes(fakeDb({ members }))).toEqual(
    new Map([['Taeyong', ['NCT 127', 'SuperM']]]),
  )
})

it('les groupes d’un seul soliste se lisent sans relire tout le monde', async () => {
  expect(await homesOf(fakeDb({ members }), 'Taeyong', ['solo'])).toEqual(['NCT 127', 'SuperM'])
  expect(await homesOf(fakeDb({ members }), 'Kei', [])).toEqual([])
})
