// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { translatorFor } from '@/lib/i18n/dictionaries'
import { SearchFromAddress } from './search-from-address'

let address = '/'
vi.mock('#i18n', () => ({ useT: () => translatorFor('fr') }))
vi.mock('next/navigation', () => ({
  usePathname: () => address,
  useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
}))
afterEach(cleanup)

it.each([
  ['/groups/red-velvet', 'Chercher « red velvet »', '/search?q=red%20velvet'],
  [
    '/artists/%EC%B9%B4%EB%A6%AC%EB%82%98',
    'Chercher « 카리나 »',
    `/search?q=${encodeURIComponent('카리나')}`,
  ],
])('%s propose de chercher ses mots', (path, label, href) => {
  address = path
  render(<SearchFromAddress />)
  const link = screen.getByRole('link')
  // L'espace avant un guillemet français ne se coupe pas.
  expect(link.textContent?.replace(/\s/g, ' ')).toBe(label)
  expect(link.getAttribute('href')).toBe(href)
})

it.each(['/', '/show/2026-01-05', '/groups/%E0%A4%A'])('%s : rien à chercher', (path) => {
  address = path
  render(<SearchFromAddress />)
  expect(screen.queryByRole('link')).toBeNull()
})
