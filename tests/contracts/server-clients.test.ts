import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { createPublicClient } from '@/lib/supabase/public'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }))

// Chaque page laissait six minuteries derrière elle, et le serveur gardait tout ce qu'elle avait lu :
// 1,9 Go une fois le site parcouru (2027-01-02).
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})
it.each([
  ['visiteur', createPublicClient],
  ['service', createServiceClient],
  ['cookies', createClient],
])('le client « %s » ne laisse aucune minuterie derrière lui', async (_, create) => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://essai.supabase.co')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'essai')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'essai')
  vi.useFakeTimers()
  const client = await create()
  // La réponse n'arrive qu'une fois le client prêt.
  await client.auth.getSession()
  expect(vi.getTimerCount()).toBe(0)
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
