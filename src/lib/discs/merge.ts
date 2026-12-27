import { normalize } from '@/lib/scrapers/group-match'
import { STORES, appleAlbumOf, type Numbers, type Store } from './stores'

export const DISC_KINDS = ['album', 'ep', 'single'] as const
export type DiscKind = (typeof DISC_KINDS)[number]

/** Un disque chez Apple Music, et les boutiques où ce numéro existe. */
export interface AppleAlbum {
  album_id: number
  title: string
  kind: string
  released_on: string
  stores: string[]
  /** Sa page, demandée à Spotify. */
  spotify_id?: string | null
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

/** « eight (feat. SUGA) » est « eight », « Part 2 » est « Pt. 2 ». */
const nameKey = (title: string) =>
  normalize(
    title.replace(/[([](?:feat|ft|with|prod)\b[^)\]]*[)\]]/gi, '').replace(/\bpart\b/gi, 'pt'),
  )
export const sameTitle = (a: { title: string }, b: { title: string }) =>
  nameKey(a.title) === nameKey(b.title)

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

/** Un disque, et son numéro dans chaque boutique où il se vend. */
export interface Shelf extends Titled {
  numbers: Numbers
  /** Tous ses numéros chez Apple, rééditions comprises. */
  albumIds: number[]
  spotifyId: string | null
}

/** Le même disque revient sous un autre numéro : autre boutique, ou réédition. */
function isSameDisc(shelf: Shelf, album: AppleAlbum): boolean {
  if (!sameSize(shelf, album)) return false
  if (shelf.title.toLowerCase() === album.title.toLowerCase()) return true
  // « DREAM( )SCAPE » et « DREAMSCAPE » sont deux disques, à huit mois d'écart.
  return sameTitle(shelf, album) && daysApart(shelf.released_on, album.released_on) <= 14
}

const ASIAN = /[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u
const sameDay = (a: Shelf, b: Shelf) =>
  sameSize(a, b) && daysApart(a.released_on, b.released_on) <= 1

function isLongerName(a: string, b: string): boolean {
  const [short, long] = [nameKey(a), nameKey(b)].toSorted((x, y) => x.length - y.length)
  return short.length >= 3 && long.includes(short)
}
/** « Ruby » et « Ruby - JENNIE Only », le même jour. */
const hasLongerName = (a: Shelf, b: Shelf) => sameDay(a, b) && isLongerName(a.title, b.title)
/** Un nom peut être la traduction de l'autre, ou l'autre en plus long. */
const couldBeSameName = (a: string, b: string) =>
  ASIAN.test(a) !== ASIAN.test(b) || isLongerName(a, b)

/** « Dingga » et « 딩가딩가 » : les deux seuls disques du jour, traduits ou chacun sa boutique. */
function isTranslated(a: Shelf, b: Shelf, all: readonly Shelf[]): boolean {
  if (!sameDay(a, b) || all.filter((shelf) => sameDay(shelf, a)).length !== 2) return false
  const isSplit = !STORES.some((store) => a.numbers[store] && b.numbers[store])
  // Seule la boutique américaine vend un titre et sa traduction. Au Japon, « FREEDOM » et
  // « オレンジ色の空 » de FTISLAND sont deux disques.
  const isTwiceInAmerica = Boolean(a.numbers.us && b.numbers.us)
  return isSplit || (isTwiceInAmerica && ASIAN.test(a.title) !== ASIAN.test(b.title))
}

/** Le nom américain d'abord, puis celui en lettres latines, puis le plus court. */
const nameRank = ({ title, numbers }: Shelf) =>
  (numbers.us ? 0 : 2_000) + (ASIAN.test(title) ? 1_000 : 0) + title.length

function foldTwins(
  shelves: readonly Shelf[],
  isTwin: (a: Shelf, b: Shelf, all: readonly Shelf[]) => boolean,
): Shelf[] {
  const kept: Shelf[] = []
  for (const shelf of shelves) {
    const at = kept.findIndex((other) => isTwin(other, shelf, shelves))
    if (at < 0) {
      kept.push(shelf)
      continue
    }
    const [main, twin] = [kept[at], shelf].toSorted((a, b) => nameRank(a) - nameRank(b))
    kept[at] = {
      ...main,
      numbers: { ...twin.numbers, ...main.numbers },
      albumIds: [...main.albumIds, ...twin.albumIds],
      spotifyId: main.spotifyId ?? twin.spotifyId,
    }
  }
  return kept
}

/** Où ranger cette page Spotify. Son titre d'abord : un numéro Apple se trompe d'édition. */
export function shelfOf(
  disc: Titled & { apple_music_id: number | null },
  shelves: readonly Shelf[],
): Shelf | undefined {
  // MusicBrainz date « THE WAR » du jour de sa réédition : le titre compte plus que le jour.
  const distance = (shelf: Shelf) =>
    (sameSize(shelf, disc) ? 0 : 10_000) + daysApart(shelf.released_on, disc.released_on)
  const [named] = shelves
    .filter((shelf) => sameTitle(shelf, disc))
    .sort((a, b) => distance(a) - distance(b))
  if (named) return named
  const near = shelves.filter(
    (shelf) => sameSize(shelf, disc) && daysApart(shelf.released_on, disc.released_on) <= 1,
  )
  const guess =
    shelves.find(({ albumIds }) => albumIds.some((id) => id === disc.apple_music_id)) ??
    (near.length === 1 ? near[0] : undefined)
  // « 밤편지 » s'appelle « Through the Night » chez Apple. Mais « superstars » n'est pas
  // « ENEMY », le seul disque de TWICE ce jour-là.
  return guess && couldBeSameName(guess.title, disc.title) ? guess : undefined
}

/** Les pages Spotify que MusicBrainz connaît, chacune sur son disque. */
export function worldPages(
  shelves: readonly Shelf[],
  listed: readonly ListedDisc[],
): Map<Shelf, string> {
  const pages = new Map<Shelf, string>()
  for (const disc of listed) {
    const shelf = disc.spotify_id ? shelfOf(disc, shelves) : undefined
    if (shelf && !pages.has(shelf)) pages.set(shelf, disc.spotify_id!)
  }
  return pages
}

/** Les disques d'un artiste chez Apple Music, chacun une seule fois. */
export function shelve(albums: readonly AppleAlbum[]): Shelf[] {
  const shelves: Shelf[] = []
  for (const album of albums.toSorted((a, b) => a.released_on.localeCompare(b.released_on))) {
    let shelf = shelves.find((other) => isSameDisc(other, album))
    if (!shelf) {
      const { title, kind, released_on } = album
      shelf = { title, kind, released_on, numbers: {}, albumIds: [], spotifyId: null }
      shelves.push(shelf)
    }
    for (const store of album.stores as Store[]) shelf.numbers[store] ??= album.album_id
    shelf.albumIds.push(album.album_id)
    shelf.spotifyId ??= album.spotify_id ?? null
  }
  return foldTwins(foldTwins(shelves, hasLongerName), isTranslated)
}

/**
 * La discographie telle qu'on la montre. Apple dit quels disques existent, et où ;
 * Spotify y ajoute sa page, MusicBrainz à défaut, et la liste si Apple n'a rien.
 */
export function mergeDiscs(
  albums: readonly AppleAlbum[],
  listed: readonly ListedDisc[],
  country: string | null,
): ShownDisc[] {
  let shelves = shelve(albums)
  if (albums.length === 0) {
    shelves = listed.map(({ title, kind, released_on, spotify_id }) => ({
      title,
      kind,
      released_on,
      numbers: {},
      albumIds: [],
      spotifyId: spotify_id,
    }))
  } else {
    const world = worldPages(shelves, listed)
    // Spotify a répondu pour le Japon ; MusicBrainz donne l'édition mondiale.
    for (const shelf of shelves) {
      const pages = [shelf.spotifyId, world.get(shelf)]
      shelf.spotifyId = (country === 'JP' ? pages : pages.toReversed()).find(Boolean) ?? null
    }
  }

  return withoutPromoSingles(shelves)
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
