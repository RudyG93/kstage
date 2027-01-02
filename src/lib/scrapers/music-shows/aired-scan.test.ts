import { beforeEach, expect, it, vi } from 'vitest'
import { fakeDb } from '../../../../tests/helpers/fake-db'
import type { UploadItem } from '../youtube'
import { scanAiredShows } from './aired-lineups'

const uploads = vi.hoisted(() => [] as UploadItem[])
vi.mock('../youtube', async (original) => ({
  ...(await original<typeof import('../youtube')>()),
  resolveChannel: async () => ({ uploadsPlaylistId: 'UU' }),
  fetchUploadsPage: async () => ({ items: uploads, nextPageToken: undefined }),
  fetchVideoDetails: async (ids: string[]) => ({
    details: new Map(ids.map((id) => [id, { durationSec: 200, blockedIn: [] }])),
    calls: 1,
  }),
}))
const post = (day: string, ...titles: string[]) =>
  uploads.push(
    ...titles.map((title, i) => ({
      videoId: `${day}-${uploads.length + i}`,
      title,
      description: '',
      publishedAt: `${day}T12:00:00Z`,
      thumbnailUrl: null,
    })),
  )
const group = (id: string, name: string) => ({
  id,
  slug: id,
  name,
  name_aliases: [],
  is_solo: false,
  part_of: null,
})
const announced = (group_id: string, title: string, start_at: string) => ({
  id: `${group_id}-${title}`,
  group_id,
  type: 'music_show',
  title,
  start_at,
  stage_url: null as string | null,
  lineup_state: null as string | null,
})

beforeEach(() => {
  uploads.length = 0
  vi.useFakeTimers({ now: new Date('2026-12-20T03:00:00Z'), toFake: ['Date'] })
  return () => vi.useRealTimers()
})

// Show Champion, le 29 juillet et le 9 décembre 2026 : que des archives. Cinq artistes avaient « un
// passage » ce jour-là, et huit autres attendaient une vidéo qui ne viendrait pas.
it('un bilan de l’année n’est le passage de personne', async () => {
  post(
    '2026-12-09',
    '[BEST STAGE] UAU - GENE | Show Champion | EP.622 | 261209',
    "[BEST 나!왔어] NEXZ - SAUCIN' | Show Champion | EP.622 | 261209",
  )
  post('2026-12-16', 'NEXZ - SAUCIN’ l Show Champion l EP.623 l 261216')
  // La chaîne a été lue jusqu'avant le premier jour.
  post('2026-11-01', 'autre chose')
  const tables = {
    groups: [group('uau', 'UAU'), group('nexz', 'NEXZ')],
    members: [],
    show_preemptions: [],
    show_episodes: [
      { id: 'e622', show_title: 'Show Champion', kst_day: '2026-12-09', best_of: false },
      { id: 'e623', show_title: 'Show Champion', kst_day: '2026-12-16', best_of: false },
    ],
    events: [announced('uau', 'Show Champion', '2026-12-09T08:00:00Z')],
  }
  await scanAiredShows(fakeDb(tables), 'key', { shows: ['show-champion'] })
  expect(tables.show_episodes.map(({ best_of }) => best_of)).toEqual([true, false])
  expect(
    tables.events.map(({ group_id, start_at, lineup_state }) => [group_id, start_at, lineup_state]),
  ).toEqual([
    ['uau', '2026-12-09T08:00:00Z', 'unconfirmed'],
    ['nexz', '2026-12-16T08:00:00.000Z', 'aired'],
  ])
})
