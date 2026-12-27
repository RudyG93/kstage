// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { DateCredit } from './date-credit'

afterEach(cleanup)

const licences = () =>
  screen
    .getAllByRole('link')
    .map((link) => link.getAttribute('href')!)
    .filter((href) => href.includes('creativecommons.org'))

// La licence oblige à la citer, et à citer la bonne : Fandom est en 3.0, Wikipedia
// en 4.0. Le lien menait à la 4.0 pour les deux.
it('chaque source mène à sa version de la licence', () => {
  render(<DateCredit of="concerts" />)
  expect(licences()).toEqual(['https://creativecommons.org/licenses/by-sa/3.0/'])
  cleanup()
  render(<DateCredit of="releases" />)
  expect(licences()).toEqual([
    'https://creativecommons.org/licenses/by-sa/3.0/',
    'https://creativecommons.org/licenses/by-sa/4.0/',
  ])
})
