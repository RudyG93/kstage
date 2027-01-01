// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => import('../../../tests/helpers/live-address'))
vi.mock('./instant-groups', async (original) => ({
  ...(await original<typeof import('./instant-groups')>()),
  loadGroups: async () => [
    { slug: 'twice', name: 'TWICE', image: null, isSolo: false, artistSlug: null, aliases: [] },
  ],
}))

import { HeaderSearch } from './header-search'
import { SearchInput } from './search-input'

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', async () =>
    Response.json({ members: [], events: [], mvs: [{ slug: 'tt', title: 'TT', group: 'TWICE' }] }),
  )
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const at = (address: string) => window.history.replaceState(null, '', address)
/** Le temps que le serveur réponde, et bien plus. */
const wait = () => act(() => vi.advanceTimersByTimeAsync(2000))
const type = (text: string) =>
  fireEvent.change(screen.getByLabelText('Search'), { target: { value: text } })
/** Ce que fait le navigateur quand Entrée est tapée hors d'un mot en cours. */
const pressEnter = () => fireEvent.submit(screen.getByLabelText<HTMLInputElement>('Search').form!)

// Entrée, puis la réponse : la liste se rouvrait par-dessus la page des résultats.
it('une réponse en retard ne rouvre pas la liste de l’en-tête', async () => {
  at('/')
  render(<HeaderSearch />)
  type('twice')
  await wait()
  expect(screen.getByRole('listbox')).toHaveTextContent('TT')

  type('twice tt')
  pressEnter()
  expect(window.location.search).toBe('?q=twice%20tt')
  await wait()
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

  type('tw')
  type('')
  await wait()
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
})

// Au clavier japonais ou coréen, Entrée valide d'abord le mot en cours d'écriture.
it('valider un mot japonais ne lance pas la recherche', () => {
  at('/')
  render(<HeaderSearch />)
  type('かりな')
  fireEvent.keyDown(screen.getByLabelText('Search'), { key: 'Enter', isComposing: true })
  expect(window.location.search).toBe('')
  pressEnter()
  expect(window.location.search).toBe(`?q=${encodeURIComponent('かりな')}`)
})

it('la touche « Rechercher » d’un téléphone cherche tout de suite et range le clavier', () => {
  at('/search')
  render(<SearchInput />)
  type('twice')
  pressEnter()
  expect(window.location.search).toBe('?q=twice')
  expect(screen.getByLabelText('Search')).not.toHaveFocus()
})

// On cliquait TWICE, et un quart de seconde après on était renvoyé à la recherche.
it('un clic annule la recherche qui attendait la fin de la frappe', async () => {
  at('/search')
  render(<SearchInput />)
  await wait()
  type('twice')
  const link = screen.getByRole('link', { name: /TWICE/ })
  link.addEventListener('click', (event) => event.preventDefault())
  fireEvent.click(link)
  await wait()
  expect(window.location.search).toBe('')
})

it('le champ dit ce que cherche l’adresse, sans effacer la frappe en cours', async () => {
  at('/search')
  render(<SearchInput />)
  type('twice')
  await wait()
  expect(window.location.search).toBe('?q=twice')
  // Une recherche de l'en-tête, puis le bouton Recherche.
  act(() => at('/search?q=ive'))
  expect(screen.getByLabelText('Search')).toHaveValue('ive')
  act(() => at('/search'))
  expect(screen.getByLabelText('Search')).toHaveValue('')
})

it('au retour d’un résultat, le champ ne reprend pas la main', () => {
  at('/search?q=twice')
  render(<SearchInput />)
  expect(screen.getByLabelText('Search')).not.toHaveFocus()
  cleanup()
  at('/search')
  render(<SearchInput />)
  expect(screen.getByLabelText('Search')).toHaveFocus()
})
