import { describe, expect, it, vi } from 'vitest'
import { fakeDb } from '../../../../tests/helpers/fake-db'
import type { HealthContext } from './context'

vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))

const { unfoundReleases } = await import('./catalogue')

describe('unfoundReleases : une sortie qui n’a pas eu lieu', () => {
  const release = (group_id: string, title: string, day: string, more = {}) => ({
    group_id,
    title,
    type: 'release',
    hidden: false,
    apple_music_id: null,
    apple_music_world_id: null,
    start_at: `${day}T09:00:00.000Z`,
    groups: { name: group_id },
    ...more,
  })

  it('UNCHILD reporté est signalé ; un disque ou un clip suffit à lever le doute', async () => {
    const events = [
      release('UNCHILD', 'Ting Ting', '2026-09-24'),
      release('iii', 'WaiT', '2026-09-20'),
      release('NEXZ', 'SAUCIN’', '2026-09-20', { apple_music_id: 1 }),
      release('IVE', 'Hier', '2026-10-13'),
    ]
    const mvRows = [{ group_id: 'iii', type: 'mv', start_at: '2026-09-20T09:01:00.000Z' }]
    const [check] = await unfoundReleases({
      supabase: fakeDb({ events }),
      now: new Date('2026-10-15T00:00:00Z'),
      mvRows,
    } as unknown as HealthContext)
    expect(check.sample).toEqual(['UNCHILD : Ting Ting — 2026-09-24'])
  })
})
