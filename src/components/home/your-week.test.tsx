// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { YourWeek } from '@/components/home/your-week'
import { LOCALES, type Locale } from '@/lib/i18n/config'
import { translatorFor } from '@/lib/i18n/dictionaries'

let locale: Locale = 'en'
vi.mock('#i18n', () => ({ useT: () => translatorFor(locale) }))
vi.mock('@/components/events/queue-row', () => ({ QueueRow: () => null }))

afterEach(cleanup)

// En japonais, « 28日 » ne tenait pas dans la colonne et se coupait en deux lignes.
describe('le grand chiffre du jour', () => {
  it.each(LOCALES)('n’est qu’un nombre, en %s', (one) => {
    locale = one
    const agenda = { week: [{ key: '2026-12-28', events: [] }], later: [] }
    const { container } = render(<YourWeek agenda={agenda} timeZone="Asia/Tokyo" isGlobal />)
    expect(container.querySelector('li .tabular')?.textContent).toBe('28')
  })
})
