// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

import { TimezoneCookie } from './timezone-cookie'

afterEach(() => {
  cleanup()
  refresh.mockClear()
  vi.restoreAllMocks()
  document.cookie = 'tz=; Max-Age=0; Path=/'
})

/** Une première visite, à cette heure-là, sur une page que le serveur a faite pour `served`. */
function visit(here: string, served: string) {
  const own = new Intl.DateTimeFormat('en').resolvedOptions()
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
    ...own,
    timeZone: here,
  })
  render(<TimezoneCookie served={served} />)
  return { cookie: document.cookie, redone: refresh.mock.calls.length > 0 }
}

// À la première visite, la page partait à l'heure de Séoul et se redemandait tout entière.
it('ne redemande la page que si l’heure supposée était fausse', () => {
  expect(visit('Europe/Paris', 'Europe/Paris')).toEqual({
    cookie: 'tz=Europe%2FParis',
    redone: false,
  })
  cleanup()
  document.cookie = 'tz=; Max-Age=0; Path=/'
  // « Japan » est le nom que Vercel donne à Tokyo, et Séoul vit à la même heure.
  expect(visit('Asia/Tokyo', 'Japan').redone).toBe(false)
  cleanup()
  document.cookie = 'tz=; Max-Age=0; Path=/'
  expect(visit('Asia/Tokyo', 'Asia/Seoul').redone).toBe(false)
  cleanup()
  document.cookie = 'tz=; Max-Age=0; Path=/'
  // Même heure l'hiver, pas l'été.
  expect(visit('Africa/Lagos', 'Europe/Paris').redone).toBe(true)
})
