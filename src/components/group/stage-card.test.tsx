// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { GroupStage } from '@/lib/events/queries'
import { translatorFor } from '@/lib/i18n/dictionaries'
import { StageCard } from './stage-card'

vi.mock('#i18n', () => ({ useT: () => translatorFor('fr') }))
afterEach(cleanup)

const stage = {
  title: 'Music Bank',
  episode_number: 1297,
  start_at: '2026-08-21T08:00:00Z',
  stage_url: null,
  image_url: null,
} as GroupStage

// L'étiquette « page de l'épisode » remplaçait ce qui est écrit sur la vignette : qui commande
// à la voix, ou n'y voit pas, n'avait jamais « Pas de vidéo » (tripleS, 2026-12-30).
it('le nom du lien dit aussi ce qui est écrit dessus', () => {
  render(<StageCard stage={stage} />)
  expect(screen.getByRole('link', { name: /Music Bank #1297.*Pas de vidéo/ })).toBeTruthy()
})

it('prévient que la vidéo ouvre un autre site', () => {
  render(
    <StageCard stage={{ ...stage, stage_url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa' }} />,
  )
  expect(screen.getByRole('link', { name: /voir le passage.*ouvre un autre site/ })).toBeTruthy()
})
