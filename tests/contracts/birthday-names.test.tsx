// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { QueueRow } from '@/components/events/queue-row'
import { generateAnniversaries } from '@/lib/events/anniversaries'
import { translatorFor } from '@/lib/i18n/dictionaries'
import { buildCalendarFeed } from '@/lib/ical/feed'

/**
 * Un anniversaire dit toujours QUI. Une soliste a le nom de son « groupe », et le
 * site retire ce nom des titres : « Jennie — 31 » devenait « 31 ». Corrigé une
 * première fois là où le titre est écrit, avec un test à cet endroit ; l'écran,
 * lui, l'effaçait toujours. Ce contrat part donc des données et lit l'écran.
 */
const group = (name: string, is_solo: boolean) => ({
  id: name,
  slug: name.toLowerCase(),
  artist_slug: is_solo ? name.toLowerCase() : null,
  name,
  color_hex: null,
  image_url: null,
  image_landscape: null,
  banner_url: null,
  debut_date: null,
  is_solo,
})

describe.each([
  { who: 'Jennie', birthday: '1996-01-16', in: group('Jennie', true), title: 'Jennie — 31' },
  { who: 'Karina', birthday: '2000-01-11', in: group('aespa', false), title: 'Karina — 27' },
])('anniversaire de $who', ({ who, birthday, in: home, title }) => {
  const member = { group_id: home.id, slug: who, stage_name: who, birthday, photo_url: null }
  const [event] = generateAnniversaries([home], [member], { todayKey: '2026-12-24', days: 30 })

  it('sur l’accueil, le calendrier et les pages', () => {
    render(<QueueRow event={event} timeZone="Asia/Tokyo" />)
    expect(screen.getByText(title)).toBeTruthy()
  })

  it('dans l’agenda du téléphone, une seule fois', () => {
    const t = translatorFor('fr')
    const ics = buildCalendarFeed({ events: [], anniversaries: [event], siteUrl: 'https://x', t })
    const summary = /SUMMARY:(.*)/.exec(ics)![1].trim()
    expect(summary).toBe(`🎂 ${home.is_solo ? title : title.replace(' — ', ` (${home.name}) — `)}`)
  })
})
