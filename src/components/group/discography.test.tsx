// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Discography } from '@/components/group/discography'
import type { ShownDisc } from '@/lib/discs/merge'
import { translatorFor } from '@/lib/i18n/dictionaries'

vi.mock('#i18n', () => ({ useT: () => translatorFor('fr') }))
afterEach(cleanup)

const disc = (n: number, over: Partial<ShownDisc> = {}): ShownDisc => ({
  key: `d${n}`,
  title: `Disque ${n}`,
  kind: 'ep',
  released_on: `2026-0${n}-01`,
  spotifyId: `${n}`.repeat(22),
  apple: {
    url: `https://music.apple.com/jp/album/${n}`,
    embedUrl: `https://embed.music.apple.com/jp/album/${n}`,
  },
  ...over,
})
const EXO = {
  name: 'EXO',
  links: { spotify: 'https://open.spotify.com/artist/3cjEqqelV9zb4BYE3qDQ4O' },
}
const players = () => [...document.querySelectorAll('iframe')].map((f) => f.src)
const click = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }))

describe('la discographie', () => {
  it('ne demande rien à personne avant qu’on ouvre un disque, puis un seul à la fois', () => {
    render(<Discography artist={EXO} discs={[disc(1), disc(2)]} />)
    expect(players()).toEqual([])
    click(/Disque 1/)
    expect(players()).toEqual([`https://open.spotify.com/embed/album/${'1'.repeat(22)}`])
    click(/Disque 2/)
    expect(players()).toEqual([`https://open.spotify.com/embed/album/${'2'.repeat(22)}`])
    click(/Disque 2/)
    expect(players()).toEqual([])
  })

  it('sept disques : tous montrés. Huit : cinq, et un bouton qui vaut le coup', () => {
    const titles = (count: number) => {
      cleanup()
      render(
        <Discography artist={EXO} discs={Array.from({ length: count }, (_, i) => disc(i + 1))} />,
      )
      return screen.queryByRole('button', { name: /Toutes les sorties/ })?.textContent ?? null
    }
    expect(titles(7)).toBeNull()
    expect(titles(8)).toBe('Toutes les sorties (8)')
  })

  it('un disque mène à sa page chez nous, s’il en a une', () => {
    render(<Discography artist={EXO} discs={[disc(1, { comeback: 'exo-disque' }), disc(2)]} />)
    const links = screen.getAllByRole('link', { name: /Titres et vidéos/ })
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/comeback/exo-disque'])
  })

  it('sans page Spotify, il s’écoute chez Apple Music', () => {
    render(<Discography artist={EXO} discs={[disc(1, { spotifyId: null })]} />)
    click(/Disque 1/)
    expect(players()).toEqual(['https://embed.music.apple.com/jp/album/1'])
  })

  it('chaque logo mène au disque : jamais une recherche', () => {
    render(
      <Discography
        artist={EXO}
        discs={[disc(1), disc(2, { spotifyId: null }), disc(3, { apple: null })]}
      />,
    )
    const links = screen.getAllByRole('link', { name: /Écouter/ })
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'https://music.apple.com/jp/album/1',
      `https://open.spotify.com/album/${'1'.repeat(22)}`,
      'https://music.apple.com/jp/album/2',
      `https://open.spotify.com/album/${'3'.repeat(22)}`,
    ])
    expect(document.body.textContent).toContain('EP · 2026')
    // Celui dont personne ne connaît la page : une loupe, qui dit ce qu'elle fait.
    const search = screen.getByRole('link', { name: 'Chercher Disque 2 sur Spotify' })
    expect(search.getAttribute('href')).toBe(
      'https://open.spotify.com/search/EXO%20Disque%202/albums',
    )
  })

  it('ses titres du moment se jouent chez Spotify, si l’on connaît sa page', () => {
    render(<Discography artist={EXO} discs={[disc(1)]} />)
    click(/titres les plus écoutés/)
    expect(players()).toEqual(['https://open.spotify.com/embed/artist/3cjEqqelV9zb4BYE3qDQ4O'])
    click(/Disque 1/)
    expect(players()).toHaveLength(1)
    cleanup()
    render(<Discography artist={{ name: 'Puzzle', links: null }} discs={[disc(1)]} />)
    expect(screen.queryByRole('button', { name: /titres les plus écoutés/ })).toBeNull()
  })

  it('aucun disque : aucune section', () => {
    const { container } = render(<Discography artist={EXO} discs={[]} />)
    expect(container.innerHTML).toBe('')
  })
})
