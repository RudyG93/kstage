import { appleAlbumOf, type Numbers } from '@/lib/discs/stores'
import { normalize } from '@/lib/scrapers/group-match'
import { displayEventTitle } from './title'

// Où écouter une sortie. Un lien qui mène au disque, pas au site qui a donné la date.

export interface Release {
  title: string
  groupName: string
}

/** « HYOLYN 4th Mini Album » → « HYOLYN » : ce qui suit le nom décrit le format. */
const FORMAT_RE =
  /\s+(?:\d+(?:st|nd|rd|th)|\d+\.\d+|digital|single|mini|full|studio|solo|album|ep|pre-?release|japan(?:ese)?|korean|english|special|repackage|debut|project|winter|summer|christmas)\b.*$/i

/** Qui chante, et le nom du disque. Une sortie en solo est rangée sous le groupe. */
export function creditOf({ title, groupName }: Release): { artist: string; album: string } {
  const shown = displayEventTitle(title, groupName, null, 'release')
  const album = /[“"‘'「]([^”"’'」]+)[”"’'」]\s*$/.exec(shown)?.[1] ?? shown
  const parts = title.split(/\s+[–—]\s+/)
  const lead = parts.length > 1 ? parts[0].replace(/\s*\([^)]*\)/g, '') : ''
  const isGroup = !lead || normalize(lead).startsWith(normalize(groupName))
  return { artist: isGroup ? groupName : lead.replace(FORMAT_RE, '').trim() || groupName, album }
}

export interface ListenLinks {
  appleMusic: string
  spotify: string
}

/**
 * `null` tant que le disque n'est pas reconnu chez Apple Music : c'est la preuve
 * qu'il est en ligne. Chez Spotify, la page du disque si MusicBrainz la connaît
 * déjà ; sinon, la recherche.
 */
export function listenLinks(
  release: Release,
  numbers: Numbers,
  country: string | null,
  spotifyId?: string | null,
): ListenLinks | null {
  const apple = appleAlbumOf(numbers, country)
  if (!apple) return null
  const { artist, album } = creditOf(release)
  return {
    appleMusic: apple.url,
    spotify: spotifyId
      ? `https://open.spotify.com/album/${spotifyId}`
      : `https://open.spotify.com/search/${encodeURIComponent(`${artist} ${album}`)}/albums`,
  }
}
