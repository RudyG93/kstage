// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ClipPoster } from '@/components/events/clip-poster'
import type { MvEvent } from '@/lib/events/queries'
import { translatorFor } from '@/lib/i18n/dictionaries'
import { MvCard } from './mv-card'

vi.mock('#i18n', () => ({ useT: () => translatorFor('fr') }))
afterEach(cleanup)

const clip = (singers: string | null): MvEvent => ({
  id: 'x',
  slug: 'aespa-love-riot',
  title: "aespa GISELLE 에스파 지젤 'Love Riot' MV",
  singers,
  type: 'mv',
  mv_kind: 'main',
  start_at: '2026-10-30T09:00:00Z',
  source_url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa',
  image_url: null,
  groups: { slug: 'aespa', artist_slug: null, name: 'aespa', color_hex: null, image_url: null },
})

it('une vignette nomme celle qui chante, pas seulement son groupe', () => {
  render(<MvCard mv={clip('Giselle')} timeZone="UTC" />)
  expect(screen.getByText(/^Giselle \(aespa\) ·/)).toBeTruthy()
  cleanup()
  render(<MvCard mv={clip(null)} timeZone="UTC" />)
  expect(screen.getByText(/^aespa ·/)).toBeTruthy()
})

it('l’affiche aussi, même sur la page du groupe', () => {
  const poster = (singers: string | null) =>
    render(<ClipPoster mv={clip(singers)} label="Dernier clip" timeZone="UTC" size="feature" />)
  poster('Giselle')
  expect(screen.getByText('Dernier clip · Giselle (aespa)')).toBeTruthy()
  cleanup()
  // Chez aespa, inutile de dire que c'est aespa.
  poster(null)
  expect(screen.getByText('Dernier clip')).toBeTruthy()
})
