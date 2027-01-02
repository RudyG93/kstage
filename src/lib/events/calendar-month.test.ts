import { expect, it, vi } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'

// Un mois, tel que le calendrier le reçoit : chaque ligne dit tous les groupes qu'elle concerne.
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/events/show-schedule', () => ({
  getShowSchedule: async () => ({ off: [], episodes: [] }),
}))
vi.mock('@/lib/follows/soloists', () => ({
  getSoloists: async () => [{ groupId: 'skz', groupSlug: 'stray-kids', soloId: 'lee-know' }],
}))
vi.mock('@/lib/events/queries', () => ({
  getEventsForMonth: async () =>
    ['lee-know', 'iu'].map((id) => ({
      id: `${id}-release`,
      group_id: id,
      type: 'release',
      title: id,
      status: 'confirmed',
      start_at: '2027-01-19T09:00:00Z',
      groups: { slug: id, name: id },
    })),
}))
vi.mock('@/lib/supabase/public', () => ({
  createPublicClient: () => fakeDb({ members: PEOPLE }),
}))

const group = (id: string, more = {}) => ({
  id,
  slug: id,
  artist_slug: null,
  name: id,
  is_solo: false,
  part_of: null,
  discreet: false,
  disbanded_on: null,
  ...more,
})
const person = (group_id: string, stage_name: string, birthday: string, more = {}) => ({
  id: `${group_id}-row`,
  group_id,
  slug: `${group_id}-${stage_name.toLowerCase()}`,
  stage_name,
  birthday,
  birth_month: Number(birthday.slice(5, 7)),
  photo_url: null,
  status: 'active',
  canonical_id: null,
  groups: GROUPS.find(({ id }) => id === group_id),
  ...more,
})
const GROUPS = [
  group('nct-127'),
  group('nct-dream'),
  group('mark', { is_solo: true }),
  group('aoa'),
  group('aoa-black', { part_of: 'aoa' }),
  group('pristin', { disbanded_on: '2019-05-24' }),
  group('superm', { debut_date: '2019-10-04' }),
  group('exo', { debut_date: '2012-04-08' }),
  group('kai', { is_solo: true }),
  group('x1', { debut_date: '2019-08-27', disbanded_on: '2020-01-06' }),
  group('wei', { debut_date: '2020-10-05' }),
]
const PEOPLE = [
  person('nct-127', 'Mark', '1999-01-30', { canonical_id: 'mark-row' }),
  person('nct-dream', 'Mark', '1999-01-30', { canonical_id: 'mark-row' }),
  person('mark', 'Mark', '1999-01-30'),
  person('aoa', 'Jimin', '1991-01-08', { status: 'former' }),
  person('aoa-black', 'Jimin', '1991-01-08', { canonical_id: 'aoa-row' }),
  person('pristin', 'Kyulkyung', '1998-01-16'),
  person('nct-127', 'Johnny', '1995-02-09', { id: 'johnny-row' }),
  person('superm', 'Kai', '1994-01-14', { canonical_id: 'kai-row' }),
  person('exo', 'Kai', '1994-01-14', { canonical_id: 'kai-row' }),
  person('kai', 'Kai', '1994-01-14'),
  person('x1', 'Yohan', '1999-01-22', { canonical_id: 'yohan' }),
  person('wei', 'Yohan', '1999-01-22', { canonical_id: 'yohan' }),
]

const { getCalendarMonthEvents } = await import('./calendar-month')
const { slugsOf } = await import('./grouping')
const { getUpcomingAnniversariesAll } = await import('./anniversaries')

it('une sortie solo concerne aussi le groupe, un anniversaire tous les groupes', async () => {
  const month = await getCalendarMonthEvents(2027, 1, 'Asia/Tokyo')
  const concerned = (start: string) =>
    month.filter((e) => e.title.startsWith(start)).map((e) => slugsOf(e).toSorted())
  expect(concerned('lee-know')).toEqual([['lee-know', 'stray-kids']])
  expect(concerned('iu')).toEqual([['iu']])
  // Un seul anniversaire, que le verra aussi qui ne suit que NCT DREAM, ou que Mark.
  expect(concerned('Mark')).toEqual([['mark', 'nct-127', 'nct-dream']])
  // Partie d'AOA, elle ne revient pas au calendrier par une sous-unité d'autrefois.
  expect(concerned('Jimin')).toEqual([])
  // D'un groupe séparé : seulement pour qui le suit.
  const isHidden = (name: string) => month.find((e) => e.title.startsWith(name))?.groups?.discreet
  expect([isHidden('Kyulkyung'), isHidden('Mark')]).toEqual([true, false])
})

// Les deux fiches se valent : la première lue l'emportait, et Taeyeon était de GOT the beat.
it('un anniversaire porte le nom de son groupe, pas d’un projet ou d’un groupe fini', async () => {
  const month = await getCalendarMonthEvents(2027, 1, 'Asia/Tokyo')
  const groupOf = (name: string) => month.find((e) => e.title.startsWith(name))?.groups?.name
  expect([groupOf('Kai'), groupOf('Yohan')]).toEqual(['exo', 'wei'])
})

it('les anniversaires de la semaine passent d’un mois à l’autre', async () => {
  vi.useFakeTimers({ now: new Date('2027-01-28T12:00:00Z') })
  const names = async (days: number) =>
    (await getUpcomingAnniversariesAll(days)).map(({ title }) => title)
  expect(await names(7)).toEqual(['Mark — 28'])
  expect(await names(14)).toEqual(['Mark — 28', 'Johnny — 32'])
  vi.useRealTimers()
})
