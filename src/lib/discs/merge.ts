import { normalize } from '@/lib/scrapers/group-match'
import { appleAlbumOf, type Numbers, type Store } from './stores'

export const DISC_KINDS = ['album', 'ep', 'single'] as const
export type DiscKind = (typeof DISC_KINDS)[number]

/** Un disque chez Apple Music, et les boutiques où ce numéro existe. */
export interface AppleAlbum {
  album_id: number
  title: string
  kind: string
  released_on: string
  stores: string[]
}

/** Un disque chez MusicBrainz : c'est lui qui connaît la page Spotify. */
export interface ListedDisc {
  mbid: string
  title: string
  kind: string
  released_on: string
  spotify_id: string | null
  apple_music_id: number | null
}

export interface ShownDisc {
  key: string
  title: string
  kind: DiscKind
  released_on: string
  spotifyId: string | null
  /** `null` : pas en vente chez Apple. */
  apple: ReturnType<typeof appleAlbumOf>
}

const DAY_MS = 86_400_000
export const daysApart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY_MS

type Titled = { title: string; kind: string; released_on: string }
/** EP ou album, les sources ne sont pas d'accord ; un single, si. */
const sameSize = (a: Titled, b: Titled) => (a.kind === 'single') === (b.kind === 'single')
const sameTitle = (a: Titled, b: Titled) => normalize(a.title) === normalize(b.title)

/** « LEMONADE », le titre sorti seul pour annoncer « LEMONADE », l'album : un seul disque. */
export function withoutPromoSingles<T extends Titled>(discs: readonly T[]): T[] {
  return discs.filter(
    (single) =>
      single.kind !== 'single' ||
      !discs.some(
        (disc) =>
          disc.kind !== 'single' &&
          sameTitle(disc, single) &&
          daysApart(disc.released_on, single.released_on) <= 60,
      ),
  )
}

interface Shelf extends Titled {
  numbers: Numbers
  spotifyId: string | null
}

/**
 * La discographie telle qu'on la montre. Apple dit quels disques existent, et où ;
 * MusicBrainz y ajoute la page Spotify, reconnue par le numéro Apple, le titre ou le jour.
 */
export function mergeDiscs(
  albums: readonly AppleAlbum[],
  listed: readonly ListedDisc[],
  country: string | null,
): ShownDisc[] {
  const shelves: Shelf[] = []
  for (const album of albums) {
    // Le même disque, sous un autre numéro dans une autre boutique.
    let shelf = shelves.find(
      (s) =>
        sameTitle(s, album) &&
        sameSize(s, album) &&
        daysApart(s.released_on, album.released_on) <= 14,
    )
    if (!shelf) {
      const { title, kind, released_on } = album
      shelf = { title, kind, released_on, numbers: {}, spotifyId: null }
      shelves.push(shelf)
    }
    for (const store of album.stores as Store[]) shelf.numbers[store] ??= album.album_id
  }

  const alone: Shelf[] = []
  for (const disc of listed) {
    const free = shelves.filter((s) => s.spotifyId === null)
    const near = free.filter((s) => daysApart(s.released_on, disc.released_on) <= 1)
    const shelf =
      free.find((s) => Object.values(s.numbers).some((id) => id === disc.apple_music_id)) ??
      free.find((s) => sameTitle(s, disc) && daysApart(s.released_on, disc.released_on) <= 30) ??
      // « 밤편지 » s'appelle « Through the Night » chez Apple : son seul disque du jour.
      (near.length === 1 && sameSize(near[0], disc) ? near[0] : undefined)
    if (shelf) shelf.spotifyId = disc.spotify_id
    // Apple ne le connaît pas. Sans page Spotify, ou le même jour qu'un autre, on s'abstient.
    else if (
      albums.length === 0 ||
      (disc.spotify_id && !shelves.some((s) => daysApart(s.released_on, disc.released_on) <= 3))
    ) {
      const { title, kind, released_on, spotify_id } = disc
      alone.push({ title, kind, released_on, numbers: {}, spotifyId: spotify_id })
    }
  }

  return withoutPromoSingles([...shelves, ...alone])
    .sort((a, b) => b.released_on.localeCompare(a.released_on) || a.title.localeCompare(b.title))
    .map(({ numbers, title, kind, released_on, spotifyId }) => ({
      key: String(Object.values(numbers)[0] ?? spotifyId ?? `${title}-${released_on}`),
      title,
      kind: kind as DiscKind,
      released_on,
      spotifyId,
      apple: appleAlbumOf(numbers, country),
    }))
}
