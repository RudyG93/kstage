import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ServiceClient } from '@/lib/supabase/service'
import type { FandomInfobox } from './fandom'

const find = vi.fn<(name: string) => Promise<Partial<FandomInfobox> | null>>()
vi.mock('./fandom', async (original) => ({ ...(await original<object>()), findOnFandom: find }))
vi.mock('./ingest', () => ({
  deezerFans: vi.fn().mockResolvedValue(4_000),
  verifyYouTubeHandle: vi.fn().mockResolvedValue({ channelId: 'UC1', subs: 900_000 }),
}))

const { isPageOf } = await import('./fandom')
const { rateLineupArtists } = await import('./lineup-audience')

/** Une base minuscule : elle rend ses lignes, et note ce qu'on y écrit. */
function fakeDb(tables: Record<string, object[]>) {
  const writes: { table: string; patch: Record<string, unknown>; key: unknown }[] = []
  const from = (table: string) => {
    const read = Object.assign(Promise.resolve({ data: tables[table] ?? [] }), {
      eq: () => read,
      is: () => read,
      not: () => read,
      order: () => read,
      limit: () => read,
      range: () => read,
    })
    return {
      select: () => read,
      update: (patch: Record<string, unknown>) => ({
        eq: async (_: string, key: unknown) => void writes.push({ table, patch, key }),
      }),
    }
  }
  return { client: { from } as unknown as ServiceClient, writes }
}
const waiting = (display_name: string) => ({
  name_norm: display_name,
  display_name,
  audience: null,
})

afterEach(() => find.mockReset())

describe('isPageOf', () => {
  it('reconnaît un nom dans toutes ses écritures', () => {
    const page = { name: 'Baby DONT Cry', aliases: ['베이비돈크라이'] }
    expect(isPageOf(page, '베이비 돈 크라이')).toBe(true)
    expect(isPageOf(page, 'BABY DONT CRY')).toBe(true)
    expect(isPageOf(page, 'Baby')).toBe(false)
  })
})

describe('rateLineupArtists', () => {
  it('un groupe déjà là reçoit son nom coréen, et la ligne se ferme', async () => {
    find.mockResolvedValue({ name: 'Baby DONT Cry', aliases: ['베이비돈크라이'] })
    const { client, writes } = fakeDb({
      lineup_unmatched: [waiting('베이비돈크라이')],
      groups: [{ id: 'g1', name: 'Baby DONT Cry', is_solo: false, name_aliases: null }],
    })
    const result = await rateLineupArtists(client, 'clé')
    expect(result.recognized).toEqual(['베이비돈크라이 = Baby DONT Cry'])
    expect(writes).toEqual([
      { table: 'groups', patch: { name_aliases: ['베이비돈크라이'] }, key: 'g1' },
      { table: 'lineup_unmatched', patch: { status: 'created' }, key: '베이비돈크라이' },
    ])
  })

  it('un soliste du même nom reste à vérifier : les homonymes sont nombreux', async () => {
    find.mockResolvedValue({ name: 'Mark', aliases: [], youtubeHandle: 'mark' })
    const { client, writes } = fakeDb({
      lineup_unmatched: [waiting('Mark')],
      groups: [{ id: 'g1', name: 'Mark', is_solo: true, name_aliases: null }],
    })
    await rateLineupArtists(client, 'clé')
    expect(writes).toHaveLength(1)
    expect(writes[0].patch.audience).toMatchObject({ onSite: 'Mark', subs: 900_000, fans: 4_000 })
  })

  it('sa chaîne YouTube désigne le soliste, même sous un autre nom', async () => {
    find.mockResolvedValue({
      name: 'Mark Lee',
      aliases: [],
      youtubeHandle: 'mark',
      kind: 'artist',
    })
    const { client, writes } = fakeDb({
      lineup_unmatched: [waiting('Mark Lee')],
      groups: [{ id: 'g1', name: 'Mark', is_solo: true, name_aliases: null }],
      sources: [{ channel_id: 'UC1', group_id: 'g1' }],
    })
    expect((await rateLineupArtists(client, 'clé')).recognized).toEqual(['Mark Lee = Mark'])
    expect(writes[0].patch).toEqual({ name_aliases: ['Mark Lee'] })
  })

  it('un membre dont la fiche donne la chaîne du groupe n’est pas le groupe', async () => {
    find.mockResolvedValue({
      name: 'Xiaojun',
      aliases: ['샤오쥔'],
      youtubeHandle: 'wayv',
      kind: 'artist',
    })
    const { client } = fakeDb({
      lineup_unmatched: [waiting('샤오쥔')],
      groups: [{ id: 'g1', name: 'WayV', is_solo: false, name_aliases: null }],
      sources: [{ channel_id: 'UC1', group_id: 'g1' }],
    })
    expect((await rateLineupArtists(client, 'clé')).recognized).toEqual([])
  })

  it('la chaîne d’un groupe le désigne sous son ancien nom, même si Yuqi la lit aussi', async () => {
    find.mockResolvedValue({
      name: '(G)I-DLE',
      aliases: ['(여자)아이들'],
      youtubeHandle: 'idle',
      kind: 'group',
    })
    const { client } = fakeDb({
      lineup_unmatched: [waiting('(여자)아이들')],
      groups: [
        { id: 'g1', name: 'i-dle', is_solo: false, name_aliases: null },
        { id: 'g2', name: 'YUQI', is_solo: true, name_aliases: null },
      ],
      sources: [
        { channel_id: 'UC1', group_id: 'g1' },
        { channel_id: 'UC1', group_id: 'g2' },
      ],
      members: [
        { id: 'idle-yuqi', group_id: 'g1', canonical_id: 'yuqi' },
        { id: 'idle-miyeon', group_id: 'g1', canonical_id: null },
        { id: 'yuqi', group_id: 'g2', canonical_id: null },
      ],
    })
    expect((await rateLineupArtists(client, 'clé')).recognized).toEqual(['(여자)아이들 = i-dle'])
  })

  it('la chaîne d’un label ne désigne personne', async () => {
    find.mockResolvedValue({ name: 'Nouveau', aliases: [], youtubeHandle: 'label' })
    const { client, writes } = fakeDb({
      lineup_unmatched: [waiting('Nouveau')],
      groups: [
        { id: 'g1', name: 'IVE', is_solo: false, name_aliases: null },
        { id: 'g2', name: 'CRAVITY', is_solo: false, name_aliases: null },
      ],
      sources: [
        { channel_id: 'UC1', group_id: 'g1' },
        { channel_id: 'UC1', group_id: 'g2' },
      ],
    })
    await rateLineupArtists(client, 'clé')
    expect(writes[0].patch.audience).toMatchObject({ name: 'Nouveau', subs: 900_000 })
  })

  it('sans fiche Fandom, pas de fans : ce seraient ceux d’un homonyme', async () => {
    find.mockResolvedValue(null)
    const { client, writes } = fakeDb({ lineup_unmatched: [waiting('Lacuna')], groups: [] })
    await rateLineupArtists(client, 'clé')
    expect(writes[0].patch.audience).toMatchObject({ name: null, subs: 0, fans: 0 })
  })
})
