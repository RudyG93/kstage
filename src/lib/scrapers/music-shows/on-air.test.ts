import { expect, it } from 'vitest'
import { artistOnAir, bearersOf, type GroupRef } from './on-air'

const artist = (name: string, over: Partial<GroupRef> = {}): GroupRef => ({
  id: name,
  slug: name.toLowerCase(),
  name,
  aliases: [],
  homes: [],
  isSolo: false,
  ...over,
})
const seat = (page: string, stage_name: string, over = {}) => ({
  id: `${page}-${stage_name}`,
  group_id: page,
  canonical_id: null as string | null,
  stage_name,
  real_name: null as string | null,
  other_names: null as string[] | null,
  groups: { is_solo: false, part_of: null as string | null },
  ...over,
})
const solo = { groups: { is_solo: true, part_of: null } }
const release = (group_id: string, title: string, over = {}) => ({
  group_id,
  type: 'release',
  title,
  singers: null as string | null,
  ...over,
})

const artists = [
  artist('Lovelyz'),
  artist('DIA'),
  artist('Hearts2Hearts'),
  artist('i-dle', { slug: 'idle' }),
  artist('TXT'),
  artist('NCT 127'),
  artist('Stray Kids'),
  artist('LOONA'),
  artist('IU', { isSolo: true }),
  artist('Kei', { isSolo: true, homes: ['Lovelyz'], aliases: ['케이'] }),
  artist('HyunJin', { isSolo: true, homes: ['LOONA'] }),
]
const bearers = bearersOf([
  seat('Kei', 'Kei', solo),
  seat('Lovelyz', 'Kei', { canonical_id: 'Kei-Kei', real_name: 'Kim Jiyeon' }),
  seat('H//PE', 'Dia'),
  seat('TXT', 'Yeonjun'),
  seat('NCT 127', 'Jungwoo', { other_names: ['정우'] }),
  seat('HyunJin', 'HyunJin', solo),
  seat('LOONA', 'HyunJin', { canonical_id: 'HyunJin-HyunJin' }),
  seat('Stray Kids', 'Hyunjin'),
])
const onAir = (written: string, ...releases: ReturnType<typeof release>[]) =>
  artistOnAir(written, { artists, bearers, releases })?.name ?? null

it.each([
  ['Kei', 'Kei'],
  ['케이', 'Kei'],
  ['KIM JIYEON', 'Kei'],
  ['IU', 'IU'],
  // Le nom d'un groupe est à lui, même si quelqu'un d'autre le porte.
  ['DIA', 'DIA'],
  ['Heart2Hearts', 'Hearts2Hearts'],
  ['(G)I-DLE', 'i-dle'],
  ['HYUNJIN (Stray Kids)', 'Stray Kids'],
  ['HYUNJIN (LOONA)', 'HyunJin'],
  ['LUCY', null],
])('« %s » est %s', (written, name) => {
  expect(onAir(written)).toBe(name)
})

it('un nom porté par deux personnes est à celle qui vient de sortir un disque', () => {
  expect(onAir('HYUNJIN')).toBeNull()
  expect(onAir('HYUNJIN', release('HyunJin', 'Starlight'))).toBe('HyunJin')
  expect(onAir('HYUNJIN', release('Stray Kids', 'Hyunjin – Play With Fire'))).toBe('Stray Kids')
  // Le disque de son groupe n'est pas le sien.
  expect(onAir('HYUNJIN', release('Stray Kids', 'Stray Kids – KARMA'))).toBeNull()
})

it('sans page à lui, un membre est chez son groupe s’il vient de chanter seul', () => {
  expect(onAir('YEONJUN')).toBeNull()
  expect(onAir('YEONJUN', release('TXT', 'Yeonjun – NO LABELS: PART 01'))).toBe('TXT')
  const clip = release('TXT', 'YEONJUN ‘Ggum’ Official MV', { type: 'mv', singers: 'Yeonjun' })
  expect(onAir('YEONJUN', clip)).toBe('TXT')
  // « 정우 » est aussi une chanteuse : le prénom coréen de Jungwoo ne suffit pas.
  expect(onAir('정우', release('NCT 127', 'Jungwoo – Sugar'))).toBeNull()
})
