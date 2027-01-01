import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// `public/sw.js`, joué ici avec un cache et un réseau de papier.
const SITE = 'https://kstage.test'
type Handler = (event: Record<string, unknown>) => void

function install(network: (path: string) => Promise<Response>) {
  const handlers: Record<string, Handler> = {}
  const kept = new Map<string, Response>()
  const path = (of: string | { url: string }) =>
    new URL(typeof of === 'string' ? of : of.url, SITE).pathname
  const fetchPath = (of: string | { url: string }) => network(path(of))
  const cache = {
    match: async (of: string) => kept.get(path(of))?.clone(),
    put: async (of: string, response: Response) => void kept.set(path(of), response),
    add: async (of: string) => void kept.set(path(of), await fetchPath(of)),
    delete: async (of: string) => kept.delete(path(of)),
    keys: async () => [...kept.keys()].map((name) => ({ url: SITE + name })),
  }
  const self = {
    addEventListener: (type: string, handler: Handler) => (handlers[type] ??= handler),
    location: { origin: SITE },
    clients: { claim: async () => {} },
    registration: {},
    skipWaiting: () => {},
  }
  const code = readFileSync('public/sw.js', 'utf8')
  new Function('self', 'caches', 'fetch', code)(
    self,
    { open: async () => cache, match: cache.match },
    fetchPath,
  )
  return {
    kept,
    /** L'appli s'ouvre, avec ce compte. */
    appOpens: (viewer: string) => handlers.message({ data: { viewer }, waitUntil: () => {} }),
    async visit(address: string): Promise<string> {
      let answer: Promise<Response> | undefined
      handlers.fetch({
        request: { url: SITE + address, mode: 'navigate' },
        respondWith: (response: Promise<Response>) => (answer = response),
      })
      await vi.advanceTimersByTimeAsync(10_000)
      return (await answer!).text()
    },
  }
}

let account = 'lou'
let status = 200
const online = async (path: string) =>
  new Response(`<html>${path} de ${account} /_next/static/chunks/a1.js</html>`, { status })

beforeEach(() => {
  vi.useFakeTimers()
  account = 'lou'
  status = 200
})
afterEach(() => vi.useRealTimers())

it('garde l’accueil et le calendrier, et les rend sans réseau', async () => {
  let network = online
  const app = install((path) => network(path))
  app.appOpens('lou')
  await vi.advanceTimersByTimeAsync(5000)
  expect([...app.kept.keys()].sort()).toEqual([
    '/',
    '/_next/static/chunks/a1.js',
    '/calendar',
    '/offline.html',
    '/saved.json',
  ])

  network = async () => Promise.reject(new TypeError('Failed to fetch'))
  expect(await app.visit('/calendar')).toMatch(/^<html data-saved-at="\d+">\/calendar de lou/)
  expect(await app.visit('/groups/aespa')).toContain('/offline.html')
})

it('en ligne, le réseau passe toujours d’abord ; en panne, la page gardée', async () => {
  const app = install(online)
  app.appOpens('lou')
  await vi.advanceTimersByTimeAsync(5000)
  expect(await app.visit('/')).not.toContain('data-saved-at')
  status = 503
  expect(await app.visit('/')).toContain('data-saved-at')
})

it('les pages d’un compte partent dès qu’il se déconnecte', async () => {
  const app = install(online)
  app.appOpens('lou')
  await vi.advanceTimersByTimeAsync(5000)
  account = 'personne'
  app.appOpens('guest')
  await vi.advanceTimersByTimeAsync(0)
  expect(app.kept.has('/')).toBe(false)
  expect(app.kept.has('/calendar')).toBe(false)
  await vi.advanceTimersByTimeAsync(5000)
  expect(await app.kept.get('/')!.text()).toContain('de personne')
})
