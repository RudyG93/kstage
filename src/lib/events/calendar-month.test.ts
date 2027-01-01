import { expect, it, vi } from 'vitest'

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
  createPublicClient: () => ({
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        not: () => query,
        order: () => query,
        range: async () => ({ data: PEOPLE, error: null }),
        then: (resolve: (answer: unknown) => void) =>
          resolve({ data: table === 'groups' ? GROUPS : [], error: null }),
      }
      return query
    },
  }),
}))

const GROUPS = ['nct-127', 'nct-dream', 'mark'].map((id) => ({
  id,
  slug: id,
  artist_slug: null,
  name: id,
  is_solo: id === 'mark',
}))
const PEOPLE = GROUPS.map(({ id, is_solo }) => ({
  id: `${id}-row`,
  group_id: id,
  slug: `${id}-mark`,
  stage_name: 'Mark',
  birthday: '1999-01-30',
  photo_url: null,
  canonical_id: is_solo ? null : 'mark-row',
}))

const { getCalendarMonthEvents } = await import('./calendar-month')
const { slugsOf } = await import('./grouping')

it('une sortie solo concerne aussi le groupe, un anniversaire tous les groupes', async () => {
  const month = await getCalendarMonthEvents(2027, 1, 'Asia/Tokyo')
  const concerned = (start: string) =>
    month.filter((e) => e.title.startsWith(start)).map((e) => slugsOf(e).toSorted())
  expect(concerned('lee-know')).toEqual([['lee-know', 'stray-kids']])
  expect(concerned('iu')).toEqual([['iu']])
  // Un seul anniversaire, que le verra aussi qui ne suit que NCT DREAM, ou que Mark.
  expect(concerned('Mark')).toEqual([['mark', 'nct-127', 'nct-dream']])
})
