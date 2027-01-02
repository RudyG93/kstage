import { normalize, withinOneEdit } from '@/lib/scrapers/group-match'
import { isVariant } from './album-title'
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
}

/** Un disque chez MusicBrainz ou sur Kpop Wiki : eux connaissent la page Spotify. */
export interface ListedDisc {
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
  /** L'adresse de sa page : `/comeback/…`. */
  comeback?: string | null
}

const DAY_MS = 86_400_000
export const daysApart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY_MS

type Titled = { title: string; kind: string; released_on: string }
/** EP ou album, les sources ne sont pas d'accord ; un single, si. */
const sameSize = (a: Titled, b: Titled) => (a.kind === 'single') === (b.kind === 'single')

/**
 * « eight (feat. SUGA) » est « eight », « Part 2 » est « Pt. 2 ». Mais « [+ +] » et « [#] », deux
 * disques de LOONA, ne sont faits que de signes : sans eux, le même nom vide.
 */
function nameKey(title: string): string {
  const name = title.toLowerCase().replaceAll('×', 'x')
  const letters = name
    .replace(/[([](?:feat|ft|with|prod)\b[^)\]]*[)\]]/g, '')
    .replace(/\bpart\b/g, 'pt')
  return normalize(letters) || name
}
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
interface Shelf extends Titled {
  numbers: Numbers
  /** Tous ses numéros chez Apple, rééditions comprises. */
  albumIds: number[]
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
/** « Attacca », « Attaca ». */
const isTypo = (a: string, b: string) =>
  Math.min(nameKey(a).length, nameKey(b).length) >= 6 && withinOneEdit(nameKey(a), nameKey(b))
/** Un nom peut être l'autre en plus long, ou mal écrit. */
const isNearName = (a: string, b: string) => isLongerName(a, b) || isTypo(a, b)
/** Un nom peut être la traduction de l'autre. */
const couldBeTranslated = (a: string, b: string) => ASIAN.test(a) !== ASIAN.test(b)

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
    }
  }
  return kept
}

const OTHER_SIZE = 10_000
const GUESSED = 100_000

/**
 * Le disque que montre cette page Spotify, et à quel point c'est sûr : 0, le même nom, la même
 * taille, le même jour. Son titre d'abord : un numéro Apple se trompe d'édition.
 */
function shelfOf(
  disc: ListedDisc,
  shelves: readonly Shelf[],
): { shelf: Shelf; distance: number } | undefined {
  // MusicBrainz date « THE WAR » du jour de sa réédition : le titre compte plus que le jour.
  const distance = (shelf: Shelf) =>
    (sameSize(shelf, disc) ? 0 : OTHER_SIZE) + daysApart(shelf.released_on, disc.released_on)
  const [named] = shelves
    .filter((shelf) => sameTitle(shelf, disc))
    .sort((a, b) => distance(a) - distance(b))
  if (named) return { shelf: named, distance: distance(named) }
  const numbered = shelves.find(({ albumIds }) => albumIds.some((id) => id === disc.apple_music_id))
  const near = shelves.filter(
    (shelf) => sameSize(shelf, disc) && daysApart(shelf.released_on, disc.released_on) <= 1,
  )
  const guess = numbered ?? (near.length === 1 ? near[0] : undefined)
  if (!guess) return undefined
  // « 밤편지 » s'appelle « Through the Night » chez Apple. Mais « superstars » n'est pas
  // « ENEMY », le seul disque de TWICE ce jour-là, et « Fly to the youth », un titre de NOWZ,
  // n'est pas le « 我们都很棒 » que son invitée Yuqi a sorti la veille.
  const isTranslation =
    couldBeTranslated(guess.title, disc.title) &&
    (guess === numbered || guess.released_on === disc.released_on)
  return isNearName(guess.title, disc.title) || isTranslation
    ? { shelf: guess, distance: GUESSED }
    : undefined
}

/**
 * Les pages Spotify connues : une par disque, un disque par page, les plus sûres d'abord.
 * Celles de MusicBrainz passent avant : le wiki garde parfois la page d'avant un changement
 * d'agence.
 */
function spotifyPages(
  all: readonly Shelf[],
  shown: readonly Shelf[],
  sources: readonly (readonly ListedDisc[])[],
): Map<Shelf, string> {
  // Le single « AD MARE » et l'EP « AD MARE », le même jour : une seule page. Le single
  // « LEMONADE », un mois avant l'album « LEMONADE », a la sienne.
  const onDisplay = (shelf: Shelf) =>
    shown.includes(shelf)
      ? shelf
      : shown.find(
          (disc) => sameTitle(disc, shelf) && daysApart(disc.released_on, shelf.released_on) <= 3,
        )
  const pages = new Map<Shelf, string>()
  const taken = new Set<string>()
  for (const listed of sources) {
    const found = listed.flatMap((disc) => {
      const at = disc.spotify_id ? shelfOf(disc, all) : undefined
      const shelf = at && onDisplay(at.shelf)
      if (!at || !shelf) return []
      const distance = at.distance + (shelf === at.shelf ? 0 : OTHER_SIZE)
      return [{ shelf, distance, id: disc.spotify_id! }]
    })
    for (const { shelf, id } of found.sort((a, b) => a.distance - b.distance)) {
      if (pages.has(shelf) || taken.has(id)) continue
      pages.set(shelf, id)
      taken.add(id)
    }
  }
  return pages
}

/** Les disques d'un artiste chez Apple Music, chacun une seule fois. */
function shelve(albums: readonly AppleAlbum[]): Shelf[] {
  const shelves: Shelf[] = []
  for (const album of albums.toSorted((a, b) => a.released_on.localeCompare(b.released_on))) {
    let shelf = shelves.find((other) => isSameDisc(other, album))
    if (!shelf) {
      const { title, kind, released_on } = album
      shelf = { title, kind, released_on, numbers: {}, albumIds: [] }
      shelves.push(shelf)
    }
    for (const store of album.stores as Store[]) shelf.numbers[store] ??= album.album_id
    shelf.albumIds.push(album.album_id)
  }
  return foldTwins(foldTwins(shelves, hasLongerName), isTranslated)
}

/**
 * La discographie telle qu'on la montre. Apple dit quels disques existent, et où ; MusicBrainz,
 * puis Kpop Wiki, y ajoutent la page Spotify. Si Apple n'a rien, ce sont eux qui font la liste.
 */
export function mergeDiscs(
  albums: readonly AppleAlbum[],
  listed: readonly ListedDisc[],
  country: string | null,
  wiki: readonly ListedDisc[] = [],
): ShownDisc[] {
  const others = listed.length > 0 ? listed : wiki.filter(({ title }) => !isVariant(title))
  const all =
    albums.length > 0
      ? shelve(albums)
      : others.map((disc): Shelf => ({ ...disc, numbers: {}, albumIds: [] }))
  const shelves = withoutPromoSingles(all)
  const pages = spotifyPages(all, shelves, [listed, wiki])

  return shelves
    .map((shelf) => ({ ...shelf, spotifyId: pages.get(shelf) ?? null }))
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
