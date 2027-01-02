import { expect, it } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { unitNamesOnAir } from './sub-units'

const unit = (name: string, part_of: string, ...name_aliases: string[]) => ({
  id: name,
  name,
  name_aliases,
  part_of,
  links: {},
})
const release = (group_id: string, name: string, title: string, day: string) => ({
  id: title,
  group_id,
  type: 'release',
  hidden: false,
  title,
  start_at: `${day}T09:00:00+00:00`,
  groups: { name },
})

it('« BSS » n’est SEVENTEEN dans un programme que les semaines où il sort un disque', async () => {
  const groups = [
    unit('BSS', 'svt', '부석순'),
    unit('Jeonghan X Joshua', 'svt', '정한X조슈아'),
    unit('Moon', 'triples'),
    unit('EXO-KASE', 'exo'),
  ]
  const events = [
    release('svt', 'SEVENTEEN', 'BSS – Teleparty', '2025-01-08'),
    release('svt', 'SEVENTEEN', 'Jeonghan X Joshua – Dreamscape', '2026-10-19'),
    release('triples', 'tripleS', 'tripleS Single – LOVE&POP pt.2 (2026)', '2026-12-01'),
    // Annoncé pour dans deux semaines.
    release('exo', 'EXO', 'EXO-KASE – Waking Up The City', '2027-01-15'),
  ]
  const names = await unitNamesOnAir(fakeDb({ groups, events }), new Date('2027-01-02'))
  expect([...names]).toEqual([
    ['svt', ['Jeonghan X Joshua', '정한X조슈아']],
    ['exo', ['EXO-KASE']],
  ])
})
