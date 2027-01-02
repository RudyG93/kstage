import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPublicClient } from '@/lib/supabase/public'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }))

// Chaque page laissait six minuteries derrière elle, et le serveur gardait tout ce qu'elle avait lu :
// 1,9 Go une fois le site parcouru (2027-01-02).
const CLIENTS = [
  ['visiteur', createPublicClient],
  ['service', createServiceClient],
  ['cookies', createClient],
] as const
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://essai.supabase.co')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'essai')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'essai')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})
it.each(CLIENTS)('le client « %s » ne laisse aucune minuterie derrière lui', async (_, create) => {
  vi.useFakeTimers()
  const client = await create()
  // La réponse n'arrive qu'une fois le client prêt.
  await client.auth.getSession()
  expect(vi.getTimerCount()).toBe(0)
})

// « canceling statement due to statement timeout » : l'accueil et la recherche sont tombés avec elle.
it.each(CLIENTS)('le client « %s » repose une lecture abandonnée, une fois', async (_, create) => {
  const answers = [
    Response.json({ code: '57014', message: 'canceling statement' }, { status: 500 }),
    Response.json([{ id: 'x' }]),
  ]
  const asked = vi.fn<typeof fetch>(async () => answers.shift() ?? Response.error())
  vi.stubGlobal('fetch', asked)
  const client = await create()
  expect(await client.from('groups').select('id')).toMatchObject({
    data: [{ id: 'x' }],
    error: null,
  })
  // La même question mot pour mot, Next rendrait la réponse déjà reçue.
  const sent = asked.mock.calls.map(([, init]) => new Headers(init?.headers).get('x-retry-count'))
  expect(sent).toEqual([null, '1'])
})

it('une écriture ne part jamais deux fois', async () => {
  const asked = vi.fn<typeof fetch>(async () => Response.json({ code: '57014' }, { status: 500 }))
  vi.stubGlobal('fetch', asked)
  await createServiceClient().from('groups').update({ name: 'x' }).eq('id', 'y')
  expect(asked).toHaveBeenCalledTimes(1)
})

it('le serveur n’en crée pas d’autre à la main', () => {
  const makers = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .filter((file) =>
      /import \{[^}]*\bcreateClient\b[^}]*\} from '@supabase\/supabase-js'/.test(
        readFileSync(join('src', file), 'utf8'),
      ),
    )
  expect(makers).toEqual(['lib/supabase/stateless.ts'])
})
