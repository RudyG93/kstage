// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Discography } from '@/components/group/discography'
import type { Disc } from '@/lib/discs/queries'
import { translatorFor } from '@/lib/i18n/dictionaries'

vi.mock('#i18n', () => ({ useT: () => translatorFor('fr') }))
afterEach(cleanup)

const disc = (n: number, over: Partial<Disc> = {}): Disc => ({
  group_id: 'g',
  mbid: `d${n}`,
  title: `Disque ${n}`,
  kind: 'ep',
  released_on: `2026-0${n}-01`,
  spotify_id: `${n}`.repeat(22),
  apple_music_id: 100 + n,
  ...over,
})
const players = () => [...document.querySelectorAll('iframe')].map((f) => f.src)

describe('la discographie', () => {
  it('ne demande rien à Spotify avant qu’on ouvre un disque, puis un seul à la fois', () => {
    render(<Discography artist="aespa" discs={[disc(1), disc(2)]} />)
    expect(players()).toEqual([])

    fireEvent.click(screen.getByRole('button', { name: /Disque 1/ }))
    expect(players()).toEqual([`https://open.spotify.com/embed/album/${'1'.repeat(22)}`])

    fireEvent.click(screen.getByRole('button', { name: /Disque 2/ }))
    expect(players()).toEqual([`https://open.spotify.com/embed/album/${'2'.repeat(22)}`])

    fireEvent.click(screen.getByRole('button', { name: /Disque 2/ }))
    expect(players()).toEqual([])
  })

  it('chaque lien mène au disque, pas à une recherche', () => {
    render(<Discography artist="aespa" discs={[disc(1)]} />)
    const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href')
    expect(href('Écouter Disque 1 sur Spotify')).toBe(
      `https://open.spotify.com/album/${'1'.repeat(22)}`,
    )
    expect(href('Écouter Disque 1 sur Apple Music')).toBe('https://geo.music.apple.com/album/101')
    expect(document.body.textContent).toContain('EP · 2026')
  })

  it('sans page Spotify connue : pas de lecteur, mais une recherche', () => {
    render(
      <Discography artist="aespa" discs={[disc(1, { spotify_id: null, apple_music_id: null })]} />,
    )
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('link', { name: /Apple Music/ })).toBeNull()
    expect(screen.getByRole('link', { name: /Spotify/ }).getAttribute('href')).toBe(
      'https://open.spotify.com/search/aespa%20Disque%201/albums',
    )
  })

  it('aucun disque : aucune section', () => {
    const { container } = render(<Discography artist="aespa" discs={[]} />)
    expect(container.innerHTML).toBe('')
  })
})
