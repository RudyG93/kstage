import { describe, expect, it } from 'vitest'
import { mergeDiscs, type AppleAlbum, type ListedDisc } from './merge'

const album = (
  album_id: number,
  title: string,
  released_on: string,
  stores: string[],
  kind = 'album',
): AppleAlbum => ({ album_id, title, released_on, stores, kind })
const listed = (
  title: string,
  released_on: string,
  over: Partial<ListedDisc> = {},
): ListedDisc => ({
  mbid: title,
  title,
  kind: 'album',
  released_on,
  spotify_id: `spotify-${title}`,
  apple_music_id: null,
  ...over,
})
const urls = (discs: ReturnType<typeof mergeDiscs>) => discs.map((d) => d.apple?.url)

// EXO, « BIRD -THE BEST ver.- » : MusicBrainz donnait 1681529652, mort partout le
// 27/12/2026. Rudy tombait sur une page qui n'existe plus.
describe('le lien Apple Music', () => {
  const JAPAN = album(100, 'KESHIKI', '2025-03-01', ['jp'])
  const WORLD = album(200, 'KESHIKI', '2025-03-01', ['us', 'kr'])

  it('ouvre le numéro de la boutique du visiteur', () => {
    const inCountry = (country: string | null) => urls(mergeDiscs([JAPAN, WORLD], [], country))
    expect(inCountry('JP')).toEqual(['https://music.apple.com/jp/album/100'])
    expect(inCountry('KR')).toEqual(['https://music.apple.com/kr/album/200'])
    expect(inCountry('FR')).toEqual(['https://geo.music.apple.com/album/200'])
    expect(inCountry(null)).toEqual(['https://geo.music.apple.com/album/200'])
  })

  it('absent de sa boutique : une où le disque existe vraiment', () => {
    expect(urls(mergeDiscs([WORLD], [], 'JP'))).toEqual(['https://music.apple.com/us/album/200'])
    expect(urls(mergeDiscs([JAPAN], [], 'FR'))).toEqual(['https://music.apple.com/jp/album/100'])
  })

  it('ne reprend jamais le numéro de MusicBrainz', () => {
    const [disc] = mergeDiscs(
      [],
      [listed('BIRD', '2023-04-15', { apple_music_id: 1681529652 })],
      'JP',
    )
    expect(disc.apple).toBeNull()
  })
})

describe('la page Spotify', () => {
  const EXO = [
    album(1488308374, 'OBSESSION', '2019-11-27', ['us', 'jp', 'kr']),
    album(1446231540, 'LOVE SHOT', '2018-12-13', ['us', 'jp', 'kr'], 'ep'),
  ]
  const spotifyOf = (...discs: ListedDisc[]) =>
    Object.fromEntries(mergeDiscs(EXO, discs, 'JP').map((d) => [d.title, d.spotifyId]))

  it('se retrouve par le numéro Apple, le titre, ou le jour', () => {
    expect(
      spotifyOf(listed('Autre nom', '2018-01-01', { apple_music_id: 1446231540 })),
    ).toMatchObject({ 'LOVE SHOT': 'spotify-Autre nom' })
    expect(spotifyOf(listed('Obsession', '2019-11-28'))).toMatchObject({
      OBSESSION: 'spotify-Obsession',
    })
    expect(spotifyOf(listed('옵세션', '2019-11-27'))).toMatchObject({ OBSESSION: 'spotify-옵세션' })
  })

  it('un gros album inconnu de MusicBrainz est là quand même, et s’écoute chez Apple', () => {
    const [obsession] = mergeDiscs(EXO, [], 'JP')
    expect(obsession).toMatchObject({ title: 'OBSESSION', spotifyId: null })
    expect(obsession.apple?.embedUrl).toBe(
      'https://embed.music.apple.com/jp/album/1488308374?theme=auto',
    )
  })

  it('un disque que seul Spotify a s’ajoute, sauf s’il double un autre du même jour', () => {
    expect(Object.keys(spotifyOf(listed('Hors Apple', '2016-01-01')))).toContain('Hors Apple')
    const two = [listed('OBSESSION', '2019-11-27'), listed('옵세션', '2019-11-27')]
    expect(Object.keys(spotifyOf(...two))).toEqual(['OBSESSION', 'LOVE SHOT'])
  })
})

it('le single du même nom que l’album n’est pas un deuxième disque', () => {
  const discs = mergeDiscs(
    [
      album(1, 'Looks Can Kill', '2026-10-20', ['us'], 'ep'),
      album(2, 'Looks Can Kill', '2026-10-05', ['us'], 'single'),
      album(3, 'Renegade', '2026-12-02', ['us'], 'single'),
    ],
    [],
    null,
  )
  expect(discs.map((d) => [d.title, d.kind])).toEqual([
    ['Renegade', 'single'],
    ['Looks Can Kill', 'ep'],
  ])
})
