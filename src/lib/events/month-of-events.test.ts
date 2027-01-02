import { beforeEach, expect, it, vi } from 'vitest'

type Row = { id: string; type: string; status: string; start_at: string; end_at: string | null }
const database = vi.hoisted(() => ({ rows: [] as Row[] }))

/** Comme la base : elle ne rend que ce que la fenêtre demandée laisse passer. */
vi.mock('@/lib/supabase/public', () => ({
  createPublicClient: () => ({
    from: () => {
      let rows = database.rows
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        range: () => query,
        or: (conditions: string) => {
          const from = /^start_at\.gte\.([^,]+),and\(type\.eq\.concert,end_at\.gte\.\1\)$/.exec(
            conditions,
          )?.[1]
          if (from) {
            rows = rows.filter(
              ({ type, start_at, end_at }) =>
                start_at >= from || (type === 'concert' && end_at !== null && end_at >= from),
            )
          }
          return query
        },
        lt: (_: string, end: string) => ((rows = rows.filter((r) => r.start_at < end)), query),
        then: (resolve: (answer: unknown) => void) => resolve({ data: rows, error: null }),
      }
      return query
    },
  }),
}))
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))

const { getEventsForMonth } = await import('./queries')
const row = (id: string, type: string, start_at: string, end_at: string | null = null) => ({
  id,
  type,
  status: id.endsWith('sans heure') ? 'tentative' : 'confirmed',
  start_at,
  end_at,
})
const NEW_YEAR = '2026-12-31T15:00:00.000Z' // le 1er janvier à minuit, à Séoul
beforeEach(() => {
  database.rows = [
    row('concert du 1er', 'concert', NEW_YEAR, NEW_YEAR),
    row('sortie du 1er, sans heure', 'release', NEW_YEAR),
    row('concert du 31 au 1er', 'concert', '2026-12-30T15:00:00.000Z', NEW_YEAR),
    row('clip, le 1er à 0 h 30 à Séoul', 'mv', '2026-12-31T15:30:00.000Z'),
  ]
})
const seen = async (timeZone: string, year: number, month: number) =>
  (await getEventsForMonth({ year, month, timeZone })).map(({ id }) => id)

/**
 * Vu de Paris, janvier commence huit heures après Séoul : les concerts et les sorties du 1er
 * n'étaient ni en décembre ni en janvier. Chaque mois les perdait.
 */
it.each(['Asia/Tokyo', 'Europe/Paris', 'America/Los_Angeles', 'Pacific/Auckland'])(
  'le 1er janvier est en janvier, à %s',
  async (timeZone) => {
    const january = await seen(timeZone, 2027, 1)
    expect(january).toEqual(
      expect.arrayContaining([
        'concert du 1er',
        'sortie du 1er, sans heure',
        'concert du 31 au 1er',
      ]),
    )
    const december = await seen(timeZone, 2026, 12)
    expect(december).toContain('concert du 31 au 1er')
    expect(december).not.toContain('concert du 1er')
  },
)

it('un clip, lui, suit l’horloge du visiteur', async () => {
  const clip = 'clip, le 1er à 0 h 30 à Séoul'
  expect(await seen('Asia/Tokyo', 2027, 1)).toContain(clip)
  expect(await seen('Europe/Paris', 2026, 12)).toContain(clip)
  expect(await seen('Europe/Paris', 2027, 1)).not.toContain(clip)
})
