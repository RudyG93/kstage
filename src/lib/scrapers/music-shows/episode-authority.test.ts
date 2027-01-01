import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeDb } from '../../../../tests/helpers/fake-db'
import { applyEpisodeAuthority } from './episode-authority'

afterEach(() => vi.unstubAllGlobals())

describe('applyEpisodeAuthority', () => {
  it('un artiste ajouté après coup retrouve ses victoires d’avant', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false })),
    )
    const episode = (id: string, kst_day: string, winner_name: string | null) => ({
      id,
      show_title: 'Inkigayo',
      kst_day,
      episode_number: 1,
      winner_group_id: null,
      winner_name,
    })
    const tables = {
      groups: [
        { id: 'ioi', name: 'I.O.I', name_aliases: ['아이오아이'], part_of: null },
        { id: 'bigbang', name: 'BIGBANG', name_aliases: ['빅뱅'], part_of: null },
      ],
      show_episodes: [
        episode('juillet', '2026-07-12', 'I.O.I'),
        episode('septembre', '2026-09-06', 'BigBang'),
        episode('octobre', '2026-10-07', 'NiziU'),
        episode('décembre', '2026-12-27', null),
      ],
    }
    const { winnersClaimed } = await applyEpisodeAuthority(fakeDb(tables), {
      sinceKstDay: '2026-12-04',
    })
    expect(tables.show_episodes.map((e) => e.winner_group_id)).toEqual([
      'ioi',
      'bigbang',
      null,
      null,
    ])
    expect(winnersClaimed).toBe(2)
  })
})
