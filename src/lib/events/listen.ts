import { appleAlbumOf, type Numbers } from '@/lib/discs/stores'
import { bearsName, normalize } from '@/lib/scrapers/group-match'
import { spotifySearch } from '@/lib/spotify'
import { kstDayKey } from './date'
import { displayEventTitle } from './title'

// Où écouter une sortie. Un lien qui mène au disque, pas au site qui a donné la date.

export interface Release {
  title: string
  groupName: string
}

/** « HYOLYN 4th Mini Album » → « HYOLYN » : ce qui suit le nom décrit le format. */
const FORMAT_RE =
  /\s+(?:\d+(?:st|nd|rd|th)|\d+\.\d+|digital|single|mini|full|studio|solo|album|ep|pre-?release|japan(?:ese)?|china|chinese|korean|english|special|repackage|debut|project|winter|summer|christmas)\b.*$/i

/**
 * « EXO-KASE » n'est pas EXO. « RIIZE The 2nd Mini Album », si : ce qui suit décrit le disque.
 */
function isUnitName(lead: string, groupName: string): boolean {
  const name = lead.replace(FORMAT_RE, '').trim()
  if (normalize(name) === normalize(groupName)) return false
  return name === lead || /^[-‐‑]\S/.test(lead.slice(groupName.length))
}

/** Qui chante, et le nom du disque. Une sortie en solo est rangée sous le groupe. */
export function creditOf({ title, groupName }: Release): { artist: string; album: string } {
  const shown = displayEventTitle(title, groupName, null, 'release')
  const album = /[“"‘'「]([^”"’'」]+)[”"’'」]\s*$/.exec(shown)?.[1] ?? shown
  const parts = title.split(/\s+[–—]\s+/)
  const lead = parts.length > 1 ? parts[0].replace(/\s*\([^)]*\)/g, '') : ''
  const isGroup =
    !lead ||
    (normalize(lead).startsWith(normalize(groupName)) && !isUnitName(lead.trim(), groupName))
  return { artist: isGroup ? groupName : lead.replace(FORMAT_RE, '').trim() || groupName, album }
}

const COLLAB = /\s[x×&]\s/i

/**
 * Qui chante, quand ce n'est pas l'artiste chez qui la sortie est rangée : « WENDY » chez Red
 * Velvet, « LE SSERAFIM x ILLIT x KATSEYE » chez ILLIT. `isMember` : le groupe entier n'y est pas,
 * un membre ou une sous-unité seulement.
 */
export function singerOf(
  title: string,
  group: { name: string; artist_slug: string | null },
): { name: string; isMember: boolean } | null {
  const { artist } = creditOf({ title, groupName: group.name })
  if (artist === group.name) return null
  // « JEONG EUNJI » est le nom entier d'Eunji.
  if (group.artist_slug && !COLLAB.test(artist)) return null
  // « Red Velvet - Irene & Seulgi » : Red Velvet n'est pas l'un des deux.
  const isIn = artist.split(COLLAB).some((one) => bearsName([group.name], one))
  return { name: artist, isMember: !group.artist_slug && !isIn }
}

/** « WENDY (Red Velvet) », mais « EXO-KASE » : son nom dit déjà le groupe. */
const withGroup = (name: string, group: string) =>
  normalize(name).includes(normalize(group)) ? name : `${name} (${group})`

/**
 * « WENDY (Red Velvet) » : ce qu'on écrit sous le titre d'une sortie ou d'un clip, et le groupe
 * partout ailleurs. Pour un clip, le robot a déjà dit qui le signe (`singers`).
 */
export function artistOf({
  type,
  title,
  singers,
  groups: group,
}: {
  type: string
  title: string
  singers: string | null
  groups: { name: string; artist_slug: string | null }
}): string {
  if (singers) return withGroup(singers, group.name)
  const singer = type === 'release' ? singerOf(title, group) : null
  if (!singer) return group.name
  return singer.isMember ? withGroup(singer.name, group.name) : singer.name
}

/** Ce membre la chante, seul ou à deux : « Jeonghan X Joshua – DREAMSCAPE » est à chacun. */
export function isSungBy(
  names: readonly string[],
  title: string,
  group: { name: string; artist_slug: string | null },
): boolean {
  const singer = singerOf(title, group)
  return (
    Boolean(singer?.isMember) && singer!.name.split(COLLAB).some((one) => bearsName(names, one))
  )
}

/**
 * Un de ceux qui chantent, quand la ligne les cite tous : « PLAVE », « Hyojin (ONF) ». Jamais
 * l'affiche entière : « LE SSERAFIM x ILLIT x KATSEYE » s'écrivait deux fois de suite.
 */
export function nameInLineup({
  title,
  groups: group,
}: {
  title: string
  groups: { name: string; artist_slug: string | null }
}): string {
  const singer = singerOf(title, group)
  return singer?.isMember ? withGroup(singer.name, group.name) : group.name
}

/** « WENDY 웬디 'Sunkiss' MV » nomme Wendy. « ALLDAY PROJECT - 'DO IT LIKE THIS' » ne nomme pas Bailey. */
const namesSinger = (videoTitle: string, singer: string): boolean =>
  singer.split(COLLAB).some((name) => {
    const escaped = name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i').test(videoTitle)
  })

const DAY_MS = 86_400_000
const daysBetween = (a: { start_at: string }, b: { start_at: string }) =>
  Math.abs(Date.parse(kstDayKey(a.start_at)) - Date.parse(kstDayKey(b.start_at))) / DAY_MS

/**
 * Le même titre, à dix jours près : « SODA SODA », le clip, est sorti deux jours avant le disque,
 * et celui de « Doshite » une semaine après.
 */
export function isSameSong(
  clip: { title: string; start_at: string },
  release: { title: string; start_at: string },
  group: { name: string },
): boolean {
  const song = normalize(displayEventTitle(clip.title, group.name, null, 'mv'))
  const { album } = creditOf({ title: release.title, groupName: group.name })
  return song !== '' && song === normalize(album) && daysBetween(clip, release) <= 10
}

/**
 * Un clip et une sortie du même groupe, à un jour près, sont le même rendez-vous. Sauf le solo
 * d'un membre : « CAN'T KILL ME » de Bailey prenait le clip d'ALLDAY PROJECT, paru le lendemain.
 */
export function isSameRelease(
  clip: { title: string; start_at: string },
  release: { title: string; start_at: string },
  group: { name: string; artist_slug: string | null },
): boolean {
  if (daysBetween(clip, release) > 1) return false
  const singer = singerOf(release.title, group)
  return !singer?.isMember || namesSinger(clip.title, singer.name)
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
      : spotifySearch(artist, album),
  }
}
