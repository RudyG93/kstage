import { expect, it } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { loadHomes } from './homes'

it('un soliste vient de ses groupes, un groupe ne vient d’aucun', async () => {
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
  expect(await loadHomes(fakeDb({ members }))).toEqual(
    new Map([['Taeyong', ['NCT 127', 'SuperM']]]),
  )
})
