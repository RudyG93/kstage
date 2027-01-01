import { beforeEach, expect, it, vi } from 'vitest'

const release = vi.hoisted(() => ({
  id: 'e1',
  group_id: 'g1',
  slug: 'iu-unknown-person',
  title: 'IU 6th Album – Unknown Person (2027)',
  singers: null,
  type: 'release',
  start_at: '2027-01-04T09:00:00Z',
  status: 'confirmed',
  source_url: null,
  teaser_url: null,
  groups: { slug: 'iu', artist_slug: 'iu', name: 'IU', color_hex: null, image_url: null },
}))
vi.mock('@/lib/comebacks/queries', () => ({
  getRelease: async (slug: string) => (slug === release.slug ? release : null),
}))
vi.mock('@/lib/i18n/server', async () => {
  const { translatorFor } = await import('@/lib/i18n/dictionaries')
  return { getT: async () => translatorFor('fr') }
})

import { GET } from './route'

const ask = (slug: string) => GET(new Request('https://x'), { params: Promise.resolve({ slug }) })
beforeEach(() => vi.clearAllMocks())

it('une sortie, un rendez-vous, à l’heure', async () => {
  const response = await ask('iu-unknown-person')
  expect(response.headers.get('content-type')).toContain('text/calendar')
  const ics = await response.text()
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1)
  expect(ics).toContain('SUMMARY:IU — Unknown Person')
  expect(ics).toContain('DTSTART:20270104T090000Z')
  expect(ics).toContain('URL:https://kstage.vercel.app/comeback/iu-unknown-person')
  // Pas « Mes groupes » : c'est une date, pas un abonnement.
  expect(ics).toContain('X-WR-CALNAME:KStage\r\n')
})

it('une adresse inconnue répond 404', async () => {
  expect((await ask('nexiste-pas')).status).toBe(404)
})
