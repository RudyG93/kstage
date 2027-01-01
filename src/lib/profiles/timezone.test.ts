import { beforeEach, expect, it, vi } from 'vitest'

const visitor = { cookies: new Map<string, string>(), headers: new Headers(), chosen: '' }
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = visitor.cookies.get(name)
      return value && { value }
    },
  }),
  headers: async () => visitor.headers,
}))
vi.mock('@/lib/supabase/viewer', () => ({
  getViewer: async () => ({ profile: { settings: { time_zone: visitor.chosen } } }),
}))

import { getViewerTimeZone } from './timezone'

const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1'
beforeEach(() => {
  visitor.cookies.clear()
  visitor.headers = new Headers({ 'user-agent': PHONE })
  visitor.chosen = ''
})

it('ses réglages, sinon son appareil, sinon son adresse, sinon Séoul', async () => {
  expect(await getViewerTimeZone()).toBe('Asia/Seoul')
  visitor.headers.set('x-vercel-ip-timezone', 'Europe/Paris')
  expect(await getViewerTimeZone()).toBe('Europe/Paris')
  visitor.cookies.set('tz', 'Asia/Tokyo')
  expect(await getViewerTimeZone()).toBe('Asia/Tokyo')
  visitor.chosen = 'America/Lima'
  expect(await getViewerTimeZone()).toBe('America/Lima')
})

it('n’avale pas n’importe quoi', async () => {
  visitor.cookies.set('tz', 'Mars/Olympus')
  visitor.headers.set('x-vercel-ip-timezone', '??')
  expect(await getViewerTimeZone()).toBe('Asia/Seoul')
})

// Google visite depuis les États-Unis : ses résultats diraient la veille.
it('un moteur de recherche lit l’heure de Séoul', async () => {
  visitor.headers = new Headers({
    'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'x-vercel-ip-timezone': 'America/Los_Angeles',
  })
  expect(await getViewerTimeZone()).toBe('Asia/Seoul')
})
