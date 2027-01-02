import { expect, it } from 'vitest'
import { pagesToMove, type PlaceGroup, type Seated } from './main-page'

const group = (debut_date: string, more: Partial<PlaceGroup> = {}): PlaceGroup => ({
  is_solo: false,
  debut_date,
  disbanded_on: null,
  on_hiatus: false,
  image_url: 'https://example.com/a.webp',
  ...more,
})
const place = (id: string, where: PlaceGroup, more: Partial<Seated> = {}): Seated => ({
  id,
  canonical_id: null,
  status: 'active',
  group: where,
  ...more,
})
const moves = (...places: Seated[]) => pagesToMove(places).map(({ from, to }) => [from.id, to.id])

const IVE = group('2021-12-01')
const IZONE = group('2018-10-29', { disbanded_on: '2021-04-29' })

it('la page quitte un groupe séparé, ou qu’elle a quitté', () => {
  expect(moves(place('izone', IZONE), place('ive', IVE, { canonical_id: 'izone' }))).toEqual([
    ['izone', 'ive'],
  ])
  const ZEROBASEONE = group('2023-07-10')
  expect(
    moves(
      place('zb1', ZEROBASEONE, { status: 'former' }),
      place('and2ble', group('2026-05-01'), { canonical_id: 'zb1' }),
    ),
  ).toEqual([['zb1', 'and2ble']])
})

it('elle ne bouge que pour mieux', () => {
  // Momo est de TWICE avant d'être de MISAMO.
  const twice = place('twice', group('2015-10-20'))
  expect(moves(twice, place('misamo', group('2023-07-26'), { canonical_id: 'twice' }))).toEqual([])
  // Deux groupes finis : rien à gagner.
  const ioi = place('ioi', group('2016-05-04', { disbanded_on: '2017-01-31' }))
  const gugudan = group('2016-06-28', { disbanded_on: '2020-12-31' })
  expect(moves(ioi, place('gugudan', gugudan, { canonical_id: 'ioi' }))).toEqual([])
})

it('un soliste garde la sienne, et personne n’est envoyé vers une page qui n’existe pas encore', () => {
  const solo = place('solo', group('2022-06-24', { is_solo: true }))
  expect(moves(solo, place('twice', group('2015-10-20'), { canonical_id: 'solo' }))).toEqual([])
  const hidden = { ...IVE, image_url: null }
  expect(moves(place('izone', IZONE), place('ive', hidden, { canonical_id: 'izone' }))).toEqual([])
})

it('un groupe en pause laisse la page à celui qui chante', () => {
  const wei = place('wei', group('2020-10-05', { on_hiatus: true }))
  const ado = place('ado', group('2026-01-12'), { canonical_id: 'wei' })
  expect(moves(wei, ado)).toEqual([['wei', 'ado']])
})
