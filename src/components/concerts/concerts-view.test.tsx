// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ConcertsView } from './concerts-view'
import { countryCode } from '@/lib/i18n/country'
import { translatorFor } from '@/lib/i18n/dictionaries'

vi.mock('#i18n', () => ({ useT: () => translatorFor('fr') }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/concerts',
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
afterEach(cleanup)

const JAPAN = { slug: 'japan', name: 'Japan', count: 61 }
const show = (here?: typeof JAPAN) =>
  render(
    <ConcertsView
      concerts={[]}
      countries={[JAPAN]}
      country={null}
      here={here}
      followed={new Set()}
    />,
  )

it('les concerts du pays où l’on est sont à un clic', () => {
  show(JAPAN)
  const link = screen.getByRole('link', { name: 'Japon · 61 dates' })
  expect(link).toHaveAttribute('href', '/concerts/japan')
})

it('rien de plus, si ce pays n’en a pas', () => {
  show()
  expect(screen.queryByRole('link', { name: /61 dates/ })).toBeNull()
})

it('les noms de la base donnent le code que Vercel envoie', () => {
  const names = [
    'Japan',
    'South Korea',
    'Hong Kong',
    'Macau',
    'France',
    'United Kingdom',
    'Germany',
  ]
  expect(names.map(countryCode)).toEqual(['JP', 'KR', 'HK', 'MO', 'FR', 'GB', 'DE'])
})
