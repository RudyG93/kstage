// @vitest-environment jsdom
import { globSync, readFileSync } from 'node:fs'
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueueRow } from '@/components/events/queue-row'
import { dateAndTime, dayMonthYear } from '@/lib/events/date'
import { translatorFor } from '@/lib/i18n/dictionaries'

/**
 * La date suivait les réglages, et l'heure l'appareil : un compte réglé sur Paris, ouvert à Tokyo,
 * lisait « 4 janvier, 0:30 » pour le 5 (2027-01-02). Tout se dit à la même horloge.
 */
const MIDNIGHT_SHOW = '2027-01-04T15:30:00Z'

beforeEach(() => vi.useFakeTimers({ now: new Date('2027-01-04T03:00:00Z'), toFake: ['Date'] }))
afterEach(() => {
  vi.useRealTimers()
  cleanup()
})

describe('la date et l’heure vont ensemble', () => {
  const said = (timeZone: string, locale: 'fr' | 'ja' | 'en' = 'fr') =>
    dateAndTime(
      MIDNIGHT_SHOW,
      dayMonthYear(MIDNIGHT_SHOW, locale, timeZone),
      timeZone,
      translatorFor(locale),
    )

  it('à Paris, la veille au soir', () => {
    expect(said('Europe/Paris')).toBe('4 janv. 2027, 16:30 chez toi (00:30 KST)')
  })
  it('à Tokyo et à Séoul, une seule heure suffit', () => {
    expect(said('Asia/Tokyo')).toBe('5 janv. 2027, 00:30 KST')
    expect(said('Asia/Seoul', 'ja')).toBe('2027年1月5日 00:30（韓国時間）')
  })
  it('aucune espace fine : Safari et le serveur écrivent pareil', () => {
    expect(said('America/New_York', 'en')).toBe('Jan 4, 2027, 10:30 AM your time (00:30 KST)')
  })
  it('sur une ligne du calendrier aussi', () => {
    const event = {
      id: 'x',
      group_id: 'g',
      slug: null,
      title: 'Dang',
      singers: null,
      type: 'mv',
      start_at: MIDNIGHT_SHOW,
      status: 'confirmed',
      episode_number: null,
      source_url: null,
      stage_url: null,
      teaser_url: null,
      apple_music_id: null,
      apple_music_world_id: null,
      groups: null,
    } as unknown as Parameters<typeof QueueRow>[0]['event']
    const row = (timeZone: string) => {
      const text = render(<QueueRow event={event} timeZone={timeZone} />).container.textContent
      cleanup()
      return text
    }
    expect(row('Europe/Paris')).toMatch(/4:30 PM00:30 KST/)
    expect(row('Asia/Tokyo')).not.toMatch(/AM|PM/)
  })
})

it('personne n’écrit une heure sans dire laquelle', () => {
  const careless = globSync('src/**/*.{ts,tsx}')
    .filter((file) => !/\.test\./.test(file))
    .filter((file) => /\bhour: '/.test(readFileSync(file, 'utf8')))
  expect(careless.toSorted()).toEqual([
    // L'heure où la page a été gardée sur ce téléphone.
    'src/components/layout/offline-note.tsx',
    'src/lib/events/date.ts',
  ])
})
