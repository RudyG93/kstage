/**
 * L'identifiant d'un artiste dans son lien Spotify : Wikidata et MusicBrainz le connaissent aussi.
 *
 * On n'interroge pas l'API de Spotify : ses conditions (7 janvier 2027) interdisent de garder ses
 * données et de les relever par robot. Restent les liens et le lecteur intégré.
 */
export function parseSpotifyArtistId(url: string | null | undefined): string | null {
  if (!url) return null
  const m = /artist\/([A-Za-z0-9]+)/.exec(url)
  return m ? m[1] : null
}

/** Sa recherche, ouverte sur les albums. */
export const spotifySearch = (artist: string, title: string) =>
  `https://open.spotify.com/search/${encodeURIComponent(`${artist} ${title}`)}/albums`
