import { expect, it } from 'vitest'
import { isByUnit } from './unit-dates'

const groups = { name: 'EXO' }
const KASE = { name: 'EXO-KASE', name_aliases: ['엑소-카이세훈'] }
const event = (type: string, title: string, over = {}) => ({ type, title, groups, ...over })

it('reconnaît ce que signe une sous-unité, parmi les dates de son groupe', () => {
  const its = [
    event('release', 'EXO-KASE – Waking Up The City'),
    event('mv', "EXO-KASE 엑소-카이세훈 'Waking Up The City' MV", { singers: 'EXO-KASE' }),
    event('concert', 'Tokyo — Silent City (EXO-KASE)'),
    event('music_show', 'Music Bank', {
      stage_title: 'Waking Up The City - EXO-KASE [뮤직뱅크/Music Bank] | KBS 261204 방송',
    }),
  ]
  const others = [
    event('release', 'EXO 8th Album – REVERXE (2026)'),
    event('mv', "EXO 엑소 'Crown' MV", { singers: null }),
    event('concert', 'Tokyo — EXhOrizon'),
    event('music_show', 'Music Bank', { stage_title: 'Crown - EXO [뮤직뱅크/Music Bank]' }),
    event('music_show', 'Inkigayo', { stage_title: null }),
  ]
  expect([...its, ...others].filter((one) => isByUnit(one, KASE))).toEqual(its)
})

it('un nom à un signe près, et un X écrit autrement', () => {
  const show = (stage_title: string) => event('music_show', 'Inkigayo', { stage_title })
  const plus = { name: 'MAMAMOO+', name_aliases: [] }
  expect(isByUnit(show('GGBB - MAMAMOO+ [THE SHOW]'), plus)).toBe(true)
  expect(isByUnit(show('HIP - MAMAMOO [THE SHOW]'), plus)).toBe(false)
  const jxj = { name: 'Jeonghan X Joshua', name_aliases: ['정한X조슈아'] }
  expect(isByUnit(show("12 o'clock - 정한×조슈아 (SEVENTEEN) | SBS 261025 방송"), jxj)).toBe(true)
})
