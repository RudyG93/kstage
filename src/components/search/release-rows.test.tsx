// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { translatorFor } from '@/lib/i18n/dictionaries'
import { ReleaseRows } from './release-rows'

vi.mock('#i18n', () => ({ useT: () => translatorFor('fr') }))
afterEach(cleanup)

const release = (slug: string, name: string, title: string, start_at: string, url = slug) =>
  ({
    id: slug,
    slug,
    type: 'release',
    status: 'tentative',
    title,
    start_at,
    source_url: url,
    groups: { slug: name.toLowerCase(), artist_slug: null, name, image_url: null },
    release_pages: { kind: 'album' },
  }) as unknown as Parameters<typeof ReleaseRows>[0]['releases'][number]

it('dit le titre, l’artiste, le format et le jour, et mène à la page', () => {
  render(
    <ReleaseRows
      timeZone="America/Los_Angeles"
      releases={[
        release('aespa-lemonade', 'aespa', 'aespa 2nd Album – LEMONADE', '2026-05-28T15:00:00Z'),
        release('plave-lowkey', 'PLAVE', 'Lowkey', '2026-11-29T15:00:00Z', 'lowkey'),
        release('riize-lowkey', 'RIIZE', 'Lowkey', '2026-11-29T15:00:00Z', 'lowkey'),
      ]}
    />,
  )
  const rows = screen.getAllByRole('link')
  expect(rows.map((row) => row.getAttribute('href'))).toEqual([
    '/comeback/aespa-lemonade',
    '/comeback/plave-lowkey',
  ])
  expect(rows[0].textContent).toMatch(/LEMONADEaespa · Album29 mai 2026$/)
  expect(rows[1].textContent).toContain('PLAVE, RIIZE · Album')
})

it('à venir : le décompte devant la date', () => {
  const soon = new Date(Date.now() + 5 * 86_400_000).toISOString()
  render(
    <ReleaseRows
      timeZone="Asia/Tokyo"
      releases={[release('iu-x', 'IU', 'Unknown Person', soon)]}
    />,
  )
  expect(screen.getByRole('link').textContent).toMatch(/J-[456] · /)
})
