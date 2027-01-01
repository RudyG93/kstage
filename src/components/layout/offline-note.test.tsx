// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { LOCALES } from '@/lib/i18n/config'
import { OfflineNote } from './offline-note'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  delete document.documentElement.dataset.savedAt
})
const connection = (isOnline: boolean) =>
  act(() => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(isOnline)
    window.dispatchEvent(new Event(isOnline ? 'online' : 'offline'))
  })

it('le dit quand le réseau part, et se tait quand il revient', () => {
  render(<OfflineNote />)
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  connection(false)
  expect(screen.getByRole('status')).toHaveTextContent('What you see may be out of date.')
  connection(true)
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

it('dit de quand date une page gardée', () => {
  document.documentElement.dataset.savedAt = String(new Date(2027, 0, 2, 7, 4).getTime())
  render(<OfflineNote />)
  expect(screen.getByRole('status')).toHaveTextContent(/this is the page from Jan 2, 07:04/)
})

it('la page « pas de réseau » parle les langues du site', () => {
  const page = readFileSync('public/offline.html', 'utf8')
  const missing = LOCALES.filter((locale) => locale !== 'en' && !page.includes(`${locale}: [`))
  expect(missing).toEqual([])
})
