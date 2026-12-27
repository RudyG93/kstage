import { existsSync } from 'node:fs'
import { NextRequest } from 'next/server'
import { afterEach, expect, it, vi } from 'vitest'
import nextConfig from '../../next.config'
import { config, proxy } from '@/proxy'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

// De mai au 2026-12-27, `proxy.ts` était à la racine : Next l'ignorait, sans rien dire.
it('Next lit ce fichier : il est à côté de `app`, et nulle part ailleurs', () => {
  expect(existsSync('src/app')).toBe(true)
  expect(existsSync('src/proxy.ts')).toBe(true)
  for (const ignored of ['proxy.ts', 'middleware.ts']) expect(existsSync(ignored)).toBe(false)
})

it('le cookie attendu est celui de notre base, entier ou en morceaux', () => {
  const host = nextConfig.images!.remotePatterns!.map((pattern) => pattern.hostname!)
  const [project] = host.find((name) => name.endsWith('.supabase.co'))!.split('.')
  expect(config.matcher.map(({ has }) => has[0].key)).toEqual([
    `sb-${project}-auth-token`,
    `sb-${project}-auth-token.0`,
  ])
})

it('une session expirée : un seul renouvellement, rendu à la page ET au navigateur', async () => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://demo.supabase.co')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'publique')
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const session = (exp: number, refresh_token: string) => ({
    access_token: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: 'u', exp })}.c2ln`,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: exp,
    refresh_token,
    user: { id: 'u' },
  })
  const now = Math.floor(Date.now() / 1000)
  const renewals = vi.fn()
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input)
    if (url.includes('grant_type=refresh_token')) {
      renewals()
      return Response.json(session(now + 3600, 'neuf'))
    }
    return Response.json({ id: 'u' })
  })

  const cookie = `sb-demo-auth-token=base64-${encode(session(now - 60, 'vieux'))}`
  const response = await proxy(new NextRequest('https://kstage.test/', { headers: { cookie } }))

  const read = (header: string | null | undefined) => {
    const value = /sb-demo-auth-token=base64-([\w-]+)/.exec(header ?? '')?.[1] ?? ''
    return JSON.parse(Buffer.from(value, 'base64url').toString()).refresh_token
  }
  expect(renewals).toHaveBeenCalledTimes(1)
  expect(read(response.headers.getSetCookie()[0])).toBe('neuf')
  expect(read(response.headers.get('x-middleware-request-cookie'))).toBe('neuf')
})
