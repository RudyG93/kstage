// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CalendarFilterProvider } from '@/components/calendar/calendar-filters'
import { GroupFilter } from '@/components/home/group-filter'
import { translatorFor } from '@/lib/i18n/dictionaries'

vi.mock('#i18n', () => ({ useT: () => translatorFor('fr') }))
vi.mock('next/navigation', () => import('../../../tests/helpers/live-address'))
beforeEach(() => vi.stubGlobal('fetch', async () => Response.json({ events: [] })))
afterEach(() => {
  cleanup()
  window.localStorage.clear()
  vi.unstubAllGlobals()
})

const GROUPS = ['&TEAM', '13Found', 'aespa', 'i-dle', 'Rosé', 'Stray Kids'].map((name) => ({
  slug: name.toLowerCase(),
  name,
}))
const names = () => screen.getAllByRole('listitem').map((li) => li.textContent)
const show = (followedSlugs: string[]) =>
  render(
    <CalendarFilterProvider
      events={[]}
      initialMonth={{ year: 2027, month: 1 }}
      followedSlugs={followedSlugs}
      allGroups={GROUPS}
      timeZone="Asia/Tokyo"
    >
      <GroupFilter />
    </CalendarFilterProvider>,
  )

it('mes groupes en tête, et rien ne bouge quand on en décoche un', () => {
  show(['stray kids'])
  expect(names()[0]).toBe('Stray Kids')
  fireEvent.click(screen.getByRole('button', { name: 'Stray Kids', pressed: true }))
  expect(names()[0]).toBe('Stray Kids')
})

it('se cherche sans accent, sans tiret et sans espace', () => {
  show([])
  const search = (q: string) => {
    fireEvent.change(screen.getByRole('textbox'), { target: { value: q } })
    return names()
  }
  expect(search('idle')).toEqual(['i-dle'])
  expect(search('rose')).toEqual(['Rosé'])
  expect(search('straykids')).toEqual(['Stray Kids'])
})
