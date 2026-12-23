import { beforeEach, describe, expect, it, vi } from 'vitest'

const jar = vi.hoisted(() => new Map<string, string>())
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => jar.set(name, value),
    delete: (name: string) => jar.delete(name),
  }),
}))
vi.mock('@/lib/analytics/milestones', () => ({ trackFollowMilestones: vi.fn() }))

import {
  claimGuestFollows,
  GUEST_FOLLOWS_MAX,
  parseGuestFollows,
  readGuestFollows,
  writeGuestFollows,
} from './guest'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

/** Faux client Supabase : `known` = groupes existants, `rows` = lignes écrites. */
function fakeSupabase(known: string[], upsertError: { message: string } | null = null) {
  const rows: { user_id: string; group_id: string }[] = []
  const client = {
    from: (table: string) =>
      table === 'groups'
        ? {
            select: () => ({
              in: async (_: string, ids: string[]) => ({
                data: ids.filter((x) => known.includes(x)).map((x) => ({ id: x })),
                error: null,
              }),
            }),
          }
        : {
            upsert: async (r: typeof rows) => {
              if (!upsertError) rows.push(...r)
              return { error: upsertError }
            },
          },
  }
  return { client: client as unknown as Parameters<typeof claimGuestFollows>[0], rows }
}

describe('parseGuestFollows', () => {
  it('garde les identifiants valides, sans doublon', () => {
    expect(parseGuestFollows([id(1), id(2), id(1)].join('.'))).toEqual([id(1), id(2)])
  })

  it('jette tout ce qui n’est pas un identifiant', () => {
    expect(parseGuestFollows(`${id(1)}.x),or(hidden.is.true.<script>`)).toEqual([id(1)])
    expect(parseGuestFollows(undefined)).toEqual([])
  })

  it('plafonne la liste', () => {
    const many = Array.from({ length: 100 }, (_, i) => id(i)).join('.')
    expect(parseGuestFollows(many)).toHaveLength(GUEST_FOLLOWS_MAX)
    expect(parseGuestFollows(many).join('.').length).toBeLessThan(3000)
  })
})

describe('claimGuestFollows', () => {
  beforeEach(() => jar.clear())

  it('verse les groupes dans le compte et efface le cookie', async () => {
    await writeGuestFollows([id(1), id(2)])
    const { client, rows } = fakeSupabase([id(1), id(2)])
    await claimGuestFollows(client, 'u1')
    expect(rows).toEqual([
      { user_id: 'u1', group_id: id(1) },
      { user_id: 'u1', group_id: id(2) },
    ])
    expect(await readGuestFollows()).toEqual([])
  })

  it('ignore un groupe qui n’existe plus', async () => {
    await writeGuestFollows([id(1), id(9)])
    const { client, rows } = fakeSupabase([id(1)])
    await claimGuestFollows(client, 'u1')
    expect(rows.map((r) => r.group_id)).toEqual([id(1)])
  })

  it('garde le cookie si l’enregistrement échoue', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await writeGuestFollows([id(1)])
    const { client } = fakeSupabase([id(1)], { message: 'down' })
    await claimGuestFollows(client, 'u1')
    expect(await readGuestFollows()).toEqual([id(1)])
  })
})
