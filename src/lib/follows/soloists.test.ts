import { describe, expect, it, vi } from 'vitest'
import { buildComebackNotifications } from '@/lib/notifications/comebacks'

vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))

const { followsWithSoloists, loadSoloists, withSoloists, withTheirGroups } =
  await import('./soloists')

/** Ce que la base répond : la fiche dans le groupe, et la page du soliste où elle mène. */
const row = (group: string, solo: string | null, is_solo = true) => ({
  group_id: group,
  groups: { slug: `${group}-slug` },
  canonical: solo ? { group_id: solo, groups: { is_solo } } : null,
})
const database = (rows: unknown[]) => {
  const asked: string[] = []
  const query = {
    select: () => query,
    eq: (column: string, value: string) => (asked.push(`${column}=${value}`), query),
    not: () => query,
    order: () => query,
    range: async () => ({ data: rows, error: null }),
  }
  return { asked, client: { from: () => query } as unknown as Parameters<typeof loadSoloists>[0] }
}

describe('suivre un groupe, c’est aussi suivre ses membres', () => {
  it('ne retient que les membres actuels qui ont leur page de soliste', async () => {
    const { asked, client } = database([
      row('skz', 'lee-know'),
      // Kaede est de tripleS : sa fiche dans Moon mène à un groupe, pas à une page de soliste.
      row('moon', 'triples', false),
      row('nobody', null),
    ])
    expect(await loadSoloists(client)).toEqual([
      { groupId: 'skz', groupSlug: 'skz-slug', soloId: 'lee-know' },
    ])
    expect(asked).toContain('status=active')
  })

  const soloists = [
    { groupId: 'skz', groupSlug: 'stray-kids', soloId: 'lee-know' },
    { groupId: 'nct-127', groupSlug: 'nct-127', soloId: 'mark' },
    { groupId: 'nct-dream', groupSlug: 'nct-dream', soloId: 'mark' },
  ]

  it('dans un sens, puis dans l’autre', () => {
    expect([...withSoloists(['skz', 'iu'], soloists)]).toEqual(['skz', 'iu', 'lee-know'])
    expect([...withTheirGroups(['mark'], soloists)]).toEqual(['mark', 'nct-127', 'nct-dream'])
    // Suivre Lee Know n'est pas suivre Stray Kids.
    expect([...withSoloists(['lee-know'], soloists)]).toEqual(['lee-know'])
  })

  /** Le 1er janvier 2027, qui suivait Stray Kids n'aurait rien reçu pour « Know ». */
  it('prévient de la sortie solo d’un membre, une seule fois', () => {
    const follows = [
      { user_id: 'fan', group_id: 'skz' },
      { user_id: 'fan', group_id: 'lee-know' },
      { user_id: 'other', group_id: 'iu' },
    ]
    const messages = buildComebackNotifications(
      ['fan', 'other'].map((userId) => ({ userId, endpoint: userId, p256dh: '', auth: '' })),
      followsWithSoloists(follows, soloists),
      [
        {
          id: 'know',
          groupId: 'lee-know',
          groupName: 'Lee Know',
          title: 'Know',
          type: 'release',
          startAt: '2027-01-19T09:00:00Z',
          status: 'confirmed',
          url: '/comeback/know',
        },
      ],
      new Set(),
      new Date('2027-01-19T11:50:00Z'),
    )
    expect(messages.map((m) => [m.record.userId, m.payload.title])).toEqual([
      ['fan', '🔥 Out now: Lee Know — Know'],
    ])
  })
})
