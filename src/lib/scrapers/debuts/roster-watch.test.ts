import { expect, it } from 'vitest'
import { newcomers } from './roster-watch'

const known = (...names: string[]) => names.map((stage_name) => ({ stage_name, birthday: null }))

it('n’ajoute pas une deuxième fois quelqu’un écrit autrement', () => {
  expect(newcomers(['Sakurada Kenshin', 'HITOMI'], known('Kenshin', 'Hitomi'))).toEqual([])
  expect(newcomers(['Kenshin'], known('Sakurada Kenshin'))).toEqual([])
})

it('ajoute les vrais nouveaux, même avec un nom de famille déjà présent', () => {
  expect(newcomers(['Lee Minji', '', 'Sera'], known('Lee Jooin', 'Kim Minji'))).toEqual([
    'Lee Minji',
    'Sera',
  ])
})
