import { afterEach, expect, it, vi } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { heavyRobots } from '@/lib/health/checks/system'
import type { HealthContext } from '@/lib/health/checks/context'
import { createServiceClient, trafficSoFar } from './service'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

// Rien d'autre ne montre d'ici ce que le site prend aux 5 Go de Supabase.
it('un robot sait ce qu’il a lu', async () => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://base.test')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'cle')
  const rows = Array.from({ length: 1000 }, (_, i) => ({ id: i, name: 'x'.repeat(90) }))
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) =>
    init.method === 'PATCH'
      ? new Response(null, { status: 204 })
      : Response.json(rows, { status: 206 }),
  )
  const supabase = createServiceClient()
  expect(trafficSoFar(supabase)).toMatchObject({ requests: 0, megabytes: 0 })
  const { data } = await supabase.from('groups').select('id, name')
  expect(data).toEqual(rows)
  const { error } = await supabase.from('groups').update({ name: 'y' }).eq('id', 'z')
  expect(error).toBeNull()
  expect(trafficSoFar(supabase)).toMatchObject({ requests: 2, megabytes: 0.1 })
  // Chaque passage repart de zéro.
  expect(trafficSoFar(createServiceClient())).toEqual({
    requests: 0,
    megabytes: 0,
    cpuSeconds: 0,
  })
})

it('le matin, un robot trop gourmand se voit', async () => {
  const run = (source: string, traffic: object | null) => ({
    source,
    started_at: '2027-01-02T10:33:00Z',
    traffic,
  })
  const supabase = fakeDb({
    scrape_log: [
      run('youtube', { requests: 2939, megabytes: 120, cpuSeconds: 21 }),
      run('comeback', { requests: 90, megabytes: 3, cpuSeconds: 74.2 }),
      run('kopis', { requests: 12, megabytes: 1.4, cpuSeconds: 2 }),
      run('wikipedia', null),
    ],
  })
  const [check] = await heavyRobots({
    supabase,
    now: new Date('2027-01-02T21:00:00Z'),
  } as HealthContext)
  expect(check.sample).toEqual([
    'youtube — 120 Mo, 21 s de calcul (01-02T10:33)',
    'comeback — 3 Mo, 74.2 s de calcul (01-02T10:33)',
  ])
})
