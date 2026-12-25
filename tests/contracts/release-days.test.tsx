// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ComebackPoster } from '@/components/events/comeback-poster'
import { QueueRow } from '@/components/events/queue-row'
import { isAhead } from '@/lib/events/date'
import { buildComebackEntries } from '@/lib/events/comeback-months'
import { foldEvents } from '@/lib/events/grouping'
import type { UpcomingEvent } from '@/lib/events/queries'
import { translatorFor } from '@/lib/i18n/dictionaries'
import { buildCalendarFeed } from '@/lib/ical/feed'

/**
 * Une sortie est un JOUR. Le 25 décembre 2026, trois lignes disaient « Heure à
 * venir » sous une quatrième à midi, le jour même : la moitié des agences ne
 * donnent pas d'heure, et le site l'annonçait comme un manque. Ce contrat part des
 * vraies données de ce jour et lit l'écran, puis l'agenda du téléphone.
 */
const event = (name: string, over: Partial<UpcomingEvent>) =>
  ({
    id: `${name}-${over.type ?? 'release'}`,
    group_id: name,
    slug: null,
    type: 'release',
    status: 'tentative',
    end_at: null,
    episode_number: null,
    source_url: null,
    stage_url: null,
    teaser_url: null,
    groups: { slug: name, artist_slug: null, name, color_hex: null, image_url: null },
    ...over,
  }) as UpcomingEvent

// Rangée à minuit à Séoul : jour connu, heure inconnue.
const LIT_POP = event('tripleS', { title: 'Lit Pop', start_at: '2026-12-24T15:00:00Z' })
const CLIP = event('tripleS', {
  type: 'mv',
  status: 'confirmed',
  slug: 'triples-christmas-alone',
  title: "tripleS 'Christmas Alone' MV",
  start_at: '2026-12-25T09:00:00Z',
})
const UNKNOWN_PERSON = event('IU', {
  title: 'Unknown Person',
  status: 'confirmed',
  start_at: '2027-01-04T09:00:00Z',
})

const rowText = (one: UpcomingEvent, timeZone = 'Asia/Tokyo') => {
  const [folded] = foldEvents([one])
  const text = render(<QueueRow event={folded} timeZone={timeZone} withCountdown />).container
    .textContent
  cleanup()
  return text
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime('2026-12-25T05:23:00Z') // 14 h 23 à Tokyo, l'heure du message de Rudy.
})
afterEach(() => vi.useRealTimers())

describe('une sortie sans heure', () => {
  it('le jour même : le jour, et rien d’autre', () => {
    expect(rowText(LIT_POP)).toContain('D-DAY')
    expect(rowText(LIT_POP)).not.toMatch(/00:00|TBA|Out/)
  })
  it('reste à venir toute la journée, à Tokyo comme à Los Angeles', () => {
    const ahead = (nowIso: string, timeZone: string) => isAhead(LIT_POP, timeZone, nowIso)
    expect(ahead('2026-12-25T14:59:00Z', 'Asia/Tokyo')).toBe(true)
    expect(ahead('2026-12-25T15:01:00Z', 'Asia/Tokyo')).toBe(false)
    expect(ahead('2026-12-26T07:59:00Z', 'America/Los_Angeles')).toBe(true)
    expect(ahead('2026-12-26T08:01:00Z', 'America/Los_Angeles')).toBe(false)
  })
  it('le lendemain, elle est sortie', () => {
    vi.setSystemTime('2026-12-26T05:00:00Z')
    expect(rowText(LIT_POP)).toContain('Out')
  })
  it('à l’affiche, la date seule', () => {
    const { container } = render(
      <ComebackPoster event={LIT_POP} label="Next" timeZone="Asia/Tokyo" size="hero" />,
    )
    expect(container.textContent).toContain('Friday, December 25')
    expect(container.textContent).not.toMatch(/announced|KST/)
    cleanup()
  })
  it('dans l’agenda du téléphone, une journée entière', () => {
    const t = translatorFor('fr')
    const ics = buildCalendarFeed({ events: [LIT_POP], anniversaries: [], siteUrl: 'https://x', t })
    expect(ics).toContain('DTSTART;VALUE=DATE:20261225')
  })
})

describe('une heure connue', () => {
  it('s’affiche tant qu’elle est à venir', () => {
    expect(rowText(UNKNOWN_PERSON)).toContain('18:00 KST')
  })
  it('puis laisse la place à « sorti »', () => {
    vi.setSystemTime('2027-01-04T09:01:00Z')
    expect(rowText(UNKNOWN_PERSON)).toContain('Out')
    expect(rowText(UNKNOWN_PERSON)).not.toContain('KST')
  })
})

describe('l’album et son clip', () => {
  it('le même jour, une seule ligne : le clip, à son heure, qui nomme l’album', () => {
    const rows = foldEvents([LIT_POP, CLIP])
    expect(rows).toHaveLength(1)
    const { container } = render(<QueueRow event={rows[0]} timeZone="Asia/Tokyo" />)
    expect(container.textContent).toContain('Christmas Alone')
    expect(container.textContent).toContain('tripleS · Lit Pop')
    expect(container.textContent).toContain('18:00 KST')
    cleanup()
  })
  it('un album du même nom que son clip n’est pas répété', () => {
    const single = { ...LIT_POP, title: 'Christmas Alone' }
    expect(foldEvents([single, CLIP])[0].album).toBeUndefined()
  })
  it('un autre jour, ou un autre groupe : deux lignes', () => {
    expect(foldEvents([LIT_POP, { ...CLIP, start_at: '2026-12-27T09:00:00Z' }])).toHaveLength(2)
    expect(foldEvents([LIT_POP, { ...CLIP, group_id: 'USPEER' }])).toHaveLength(2)
  })
  it('page du mois : sorti dès que le clip est en ligne', () => {
    const isOut = (nowIso: string) => buildComebackEntries([LIT_POP, CLIP], nowIso)[0].isOut
    expect(isOut('2026-12-25T08:59:00Z')).toBe(false)
    expect(isOut('2026-12-25T09:01:00Z')).toBe(true)
  })
})
