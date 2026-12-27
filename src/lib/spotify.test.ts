import { describe, expect, it } from 'vitest'
import { parseSpotifyArtistId } from './spotify'

describe('parseSpotifyArtistId', () => {
  it('extrait l’id d’une URL artiste', () => {
    expect(parseSpotifyArtistId('https://open.spotify.com/artist/4epcW7GdBzjUkKmU1hIcMP')).toBe(
      '4epcW7GdBzjUkKmU1hIcMP',
    )
  })

  it('renvoie null hors URL artiste', () => {
    expect(parseSpotifyArtistId(null)).toBeNull()
    expect(parseSpotifyArtistId('https://open.spotify.com/album/xyz')).toBeNull()
  })
})
