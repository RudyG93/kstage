// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { stagesIn } from '@/lib/events/stage-video'
import { translatorFor } from '@/lib/i18n/dictionaries'
import { StageCard } from './stage-card'

vi.mock('#i18n', () => ({ useT: () => translatorFor('fr') }))
afterEach(cleanup)

const WIDE = 'https://www.youtube.com/watch?v=G8cRFmPC9y4'
const show = (country: string, stage_alt_url: string | null) => {
  const [stage] = stagesIn(
    [
      {
        id: '1',
        title: 'Music Core',
        start_at: '2026-10-10T06:15:00Z',
        episode_number: 965,
        image_url: null,
        stage_title: null,
        stage_url: 'https://www.youtube.com/watch?v=RIkvobA8G4Q',
        stage_alt_url,
        video_blocked_in: ['JP'],
      },
    ],
    country,
  )
  render(<StageCard stage={stage} />)
}

// De Tokyo, un passage sur deux ouvrait « Vidéo non disponible » (2027-01-02).
it('une scène bloquée ouvre l’autre vidéo, ou dit qu’elle est bloquée', () => {
  show('JP', WIDE)
  expect(screen.getByRole('link', { name: /voir le passage/ })).toHaveProperty('href', WIDE)
  cleanup()

  show('JP', null)
  expect(screen.getByText('Bloquée dans ton pays')).toBeTruthy()
  expect(screen.queryByRole('link', { name: /voir le passage/ })).toBeNull()
  expect(screen.getAllByRole('link')[0]).toHaveProperty('pathname', '/show/music-core/2026-10-10')
})
