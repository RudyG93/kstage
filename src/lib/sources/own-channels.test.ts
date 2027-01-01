import { expect, it } from 'vitest'
import { missingOwnChannels } from './own-channels'

const artist = (id: string, agency: string, links: Record<string, string> | null = null) => ({
  id,
  name: id,
  agency,
  is_solo: links !== null,
  links,
})
const on = (group_id: string, handle: string, channel_id: string | null = handle) => ({
  group_id,
  channel_id,
  url: `https://www.youtube.com/@${handle}`,
})

// Relevé en base le 2026-12-30.
const ARTISTS = [
  artist('Mamamoo', 'RBW'),
  artist('MONSTA X', 'Starship Entertainment'),
  artist('Moon Byul', 'RBW', { youtube: 'https://www.youtube.com/@moonbyul2da' }),
  artist('Whee In', 'With US Entertainment', { youtube: 'https://youtube.com/@Wheein_official/' }),
  artist('Wonho', 'Highline Entertainment · Maverick Management', {}),
]
const HOMES = new Map([
  ['Moon Byul', [{ id: 'Mamamoo' }]],
  ['Whee In', [{ id: 'Mamamoo' }]],
  ['Wonho', [{ id: 'MONSTA X' }]],
])
const SOURCES = [
  on('Mamamoo', 'MAMAMOO'),
  on('MONSTA X', 'monstax'),
  on('Whee In', 'wheein_official'),
]

it('relie un soliste à sa chaîne, et à celles de son groupe s’ils ont la même agence', () => {
  const missing = missingOwnChannels(ARTISTS, HOMES, SOURCES)
  expect(missing.map(({ name, channel_id }) => [name, channel_id])).toEqual([
    ['Moon Byul — YouTube', null],
    ['Moon Byul — Mamamoo', 'MAMAMOO'],
  ])
  // Au passage suivant, plus rien à ajouter.
  expect(missingOwnChannels(ARTISTS, HOMES, [...SOURCES, ...missing])).toEqual([])
})

it('reconnaît sa chaîne écrite par son numéro', () => {
  const soloist = artist('Hwasa', '', { youtube: 'https://www.youtube.com/channel/UCiM8arBZ' })
  const known = on('Hwasa', 'official_hwasa', 'UCiM8arBZ')
  expect(missingOwnChannels([soloist], new Map(), [known])).toEqual([])
})

it('un groupe reçoit la sienne, s’il n’en a pas', () => {
  const group = (id: string, youtube: string) => ({
    ...artist(id, 'Woollim Entertainment', { youtube: `https://www.youtube.com/@${youtube}` }),
    is_solo: false,
  })
  const missing = missingOwnChannels(
    // DRIPPIN n'avait que la chaîne de son label. Celle de BTS est lue : le lien, lui, est faux.
    [group('DRIPPIN', 'DRIPPIN'), group('BTS', 'BTSjapanofficial')],
    new Map(),
    [on('DRIPPIN', 'woolliment'), on('BTS', 'BTS'), on('BTS', 'HYBELABELS')],
  )
  expect(missing.map(({ url }) => url)).toEqual(['https://www.youtube.com/@DRIPPIN'])
})
