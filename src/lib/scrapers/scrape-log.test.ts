import { beforeEach, expect, it, vi } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { logScrapeRun } from './scrape-log'

const { revalidateTag } = vi.hoisted(() => ({ revalidateTag: vi.fn() }))
vi.mock('next/cache', () => ({ revalidateTag }))
beforeEach(() => revalidateTag.mockClear())

const emptied = async (source: string, status: 'ok' | 'error' = 'ok') => {
  await logScrapeRun(fakeDb({}), { source, status, startedAt: '2027-01-02T09:00:00Z' })
  return revalidateTag.mock.calls.map(([tag]) => tag).filter((tag) => tag !== 'health')
}

// Chaque robot les vidait toutes : la sauvegarde coûtait 2 Mo de relecture au visiteur suivant.
it.each([
  ['backup', []],
  ['discography', []],
  ['youtube', ['events']],
  ['kopis', ['events']],
  ['soloists', ['events', 'groups', 'members']],
  ['un_robot_nouveau', ['events', 'groups', 'members']],
])('%s ne vide que les listes qu’il change', async (source, tags) => {
  expect(await emptied(source)).toEqual(tags)
})

it('un passage raté ne vide rien', async () => {
  expect(await emptied('youtube', 'error')).toEqual([])
})
