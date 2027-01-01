// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { isSungBy } from '@/lib/events/listen'
import { translatorFor } from '@/lib/i18n/dictionaries'
import { SoloReleases } from './solo-releases'

vi.mock('#i18n', () => ({ useT: () => translatorFor('fr') }))
afterEach(cleanup)

const release = (title: string, slug: string) => ({
  id: slug,
  slug,
  type: 'release' as const,
  title,
  start_at: '2026-12-20T15:00:00Z',
  status: 'tentative' as const,
  release_pages: { kind: 'single' },
})

// « Dang » de Hyunjin est rangé chez Stray Kids : sa page n'en disait rien.
it('le titre, le format et le jour à Séoul, avec sa page', () => {
  render(
    <SoloReleases
      releases={[release('Hyunjin – Dang', 'stray-kids-dang')]}
      groupName="Stray Kids"
      timeZone="America/Los_Angeles"
    />,
  )
  const link = screen.getByRole('link')
  expect(link.textContent).toBe('DangSingle · 21 déc. 2026')
  expect(link.getAttribute('href')).toBe('/comeback/stray-kids-dang')
})

it('à qui la chante, seul ou à deux, et à personne d’autre', () => {
  const svt = { name: 'Seventeen', artist_slug: null }
  const duo = 'Jeonghan X Joshua – Dreamscape'
  const sings = (title: string, ...names: string[]) => isSungBy(names, title, svt)
  expect([sings(duo, 'Jeonghan'), sings(duo, 'Joshua'), sings(duo, 'Mingyu')]).toEqual([
    true,
    true,
    false,
  ])
  expect(sings('MINGYU (SEVENTEEN) Single – Helelleh (2026)', 'Mingyu')).toBe(true)
  // Une sortie du groupe n'est pas la sienne.
  expect(sings('SEVENTEEN 5th Album – HAPPY BURSTDAY (2026)', 'Mingyu')).toBe(false)
  expect(sings('Helelleh', 'Mingyu')).toBe(false)
})
