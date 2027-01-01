// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { QueueRow } from '@/components/events/queue-row'
import { generateShowSlots } from '@/lib/events/show-slots'
import { SHOW_DESCRIPTORS } from '@/lib/scrapers/music-shows/types'

// « Music Core, programme à venir » menait au calendrier, d'où l'on venait : toucher la ligne ne
// faisait rien, une vingtaine de fois par mois (2027-01-02).
it('une émission sans programme mène à l’émission', () => {
  const nowMs = Date.parse('2027-01-04T00:00:00Z')
  const slots = generateShowSlots({ nowMs, existing: [] })
  expect(slots).toHaveLength(SHOW_DESCRIPTORS.filter(({ weekly }) => weekly).length)
  slots.forEach((slot) => render(<QueueRow event={slot} timeZone="Europe/Paris" />))

  const ids: string[] = SHOW_DESCRIPTORS.map(({ id }) => id)
  for (const link of screen.getAllByRole('link')) {
    const [page, anchor] = link.getAttribute('href')!.split('#')
    expect(page).toBe('/shows')
    expect(ids).toContain(anchor)
  }
  // La page a bien un endroit pour chacune.
  expect(readFileSync('src/app/shows/page.tsx', 'utf8')).toMatch(/<Panel[^>]* id=\{show\.id\}/)
})
