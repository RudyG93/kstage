// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => import('../../tests/helpers/live-address'))

import { useGrowingList } from './use-growing-list'

/** Arriver en bas de la liste. */
let reachEnd = () => {}
beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(seen: (entries: { isIntersecting: boolean }[]) => void) {
        reachEnd = () => act(() => seen([{ isIntersecting: true }]))
      }
      observe() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function List({ search = '' }: { search?: string }) {
  const { count, sentinel } = useGrowingList('list', { step: 10, list: search })
  return <p ref={sentinel}>{count}</p>
}
const visit = (page: string, step: string) => {
  cleanup()
  window.history.replaceState(null, '', page)
  vi.stubGlobal('navigation', { currentEntry: { key: step } })
  return render(<List />)
}
const shown = () => Number(screen.getByRole('paragraph').textContent)

// Au retour, la liste était courte : le navigateur, qui cherchait l'ancienne hauteur, descendait
// jusqu'au bout de 500 groupes.
it('au retour, une liste est aussi longue qu’on l’avait laissée', () => {
  visit('/groups', 'a')
  reachEnd()
  reachEnd()
  expect(shown()).toBe(30)

  visit('/groups/twice', 'b')
  expect(shown()).toBe(10)
  visit('/groups', 'a')
  expect(shown()).toBe(30)
  // Ouverte de nouveau, et pas retrouvée : elle repart du début.
  visit('/groups', 'c')
  expect(shown()).toBe(10)
})

it('une autre recherche repart du début', () => {
  const page = visit('/groups', 'd')
  reachEnd()
  expect(shown()).toBe(20)
  page.rerender(<List search="red" />)
  expect(shown()).toBe(10)
})
