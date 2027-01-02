import { albumTitle, isVariant } from '@/lib/discs/album-title'
import {
  DISC_KINDS,
  daysApart,
  sameTitle,
  withoutPromoSingles,
  type DiscKind,
  type ListedDisc,
} from '@/lib/discs/merge'
import { creditOf } from '@/lib/events/listen'
import { displaySongTitle } from '@/lib/events/title'
import { parseSpotifyArtistId } from '@/lib/spotify'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'
import type { Json } from '@/types/database'
import { bearsName, normalize } from './group-match'
import { byInterest } from './interest'
import { artistsNamed, extractLinks, mbFetch } from './musicbrainz'
import { loadSubUnits, type SubUnit } from './sub-units'

// Les disques d'un artiste chez MusicBrainz, une base libre tenue par ses lecteurs : la seule
// d'où l'on ait le droit de garder l'adresse de chacun chez Spotify. La discographie, elle, vient
// d'Apple Music (`apple-albums.ts`) : ici, il manque de gros albums.

/** Le cron s'arrête à 300 secondes ; la suite attend le passage suivant. */
const TIME_BUDGET_MS = 230_000
const PAGE = 100
/** Plusieurs passages par jour, tant qu'il reste des artistes ; chacun une fois par semaine. */
const REST_DAYS = 7
/** Trois artistes de suite sans réponse : leur serveur est débordé, on n'insiste pas. */
const MAX_FAILURES = 3

export interface Disc extends ListedDisc {
  mbid: string
  kind: DiscKind
}

type Fields = Record<string, unknown>
const obj = (v: unknown): Fields => (v && typeof v === 'object' ? (v as Fields) : {})
const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** L'édition mondiale d'abord : c'est celle que le visiteur pourra ouvrir. */
const EDITIONS = ['XW', 'KR', 'JP']
const editionRank = (release: unknown) => {
  const rank = EDITIONS.indexOf(str(obj(release).country))
  return rank < 0 ? EDITIONS.length : rank
}

/** « 2021-05 » se range au premier du mois ; sans année, le disque n'a pas de place. */
function fullDate(date: string): string | null {
  const [, year, month = '01', day = '01'] = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(date) ?? []
  return year ? `${year}-${month}-${day}` : null
}

/**
 * Remix, live, bande originale : pas un disque de l'artiste. Une compilation, si, et une
 * « mixtape » aussi : c'est ainsi que sont classés « HOP » et « DO IT » de Stray Kids.
 */
const OWN_WORKS = ['Compilation', 'Mixtape/Street']
const isOwnWork = (types: unknown[]) => types.every((type) => OWN_WORKS.includes(str(type)))

const SPOTIFY_ALBUM = /open\.spotify\.com\/album\/([A-Za-z0-9]{22})/
const APPLE_ALBUM = /music\.apple\.com\/[a-z]{2}\/album\/(?:[^/?]+\/)?(\d+)/

/**
 * Le nom de cette édition, ou `null` si ce n'est qu'une déclinaison. MusicBrainz range une
 * réédition avec l'original et le dit à côté du titre : « XOXO », « repackage ».
 */
function editionTitle(release: Fields): string | null {
  const title = str(release.title)
  const note = str(release.disambiguation).replace(/^korean version$/i, '')
  if (isVariant(note ? `${title} (${note})` : title)) return null
  const isRepackage = /\brepackaged?\b/i.test(note) && !/\brepackage\b/i.test(title)
  return albumTitle(title) + (isRepackage ? ' (Repackage)' : '')
}

/**
 * Une ligne par disque : MusicBrainz en a une par édition, et par pays. « EXODUS » et
 * « LOVE ME RIGHT », sa réédition, ont chacun leur page : ce sont deux disques.
 */
export function parseDiscs(
  releases: readonly unknown[],
  today = new Date().toISOString().slice(0, 10),
): Disc[] {
  const works = Map.groupBy(
    releases.map(obj).toSorted((a, b) => editionRank(a) - editionRank(b)),
    (release) => str(obj(release['release-group']).id),
  )
  const listed = [...works].flatMap(([id, editions]) => (id ? discsOf(id, editions) : []))
  return withoutPromoSingles(listed.filter((disc) => disc.released_on <= today)).sort((a, b) =>
    b.released_on.localeCompare(a.released_on),
  )
}

const FULL_DAY = /^\d{4}-\d{2}-\d{2}$/

function discsOf(id: string, editions: readonly Fields[]): Disc[] {
  const work = obj(editions[0]['release-group'])
  const name = str(work.title)
  const kind = DISC_KINDS.find((k) => k === str(work['primary-type']).toLowerCase())
  const firstDay = str(work['first-release-date'])
  const released_on = fullDate(firstDay)
  if (!kind || !released_on || !isOwnWork(list(work['secondary-types']))) return []

  // Une première date au 1er janvier est souvent inventée : celle de l'édition en ligne est la bonne.
  const isKnownDay = FULL_DAY.test(firstDay) && !firstDay.endsWith('-01-01')
  const online: (Disc & { onlineSince: string })[] = []
  for (const release of editions) {
    // « ended » : la page n'existe plus.
    const urls = list(release.relations)
      .map(obj)
      .filter(({ ended }) => ended !== true)
      .map(({ url }) => str(obj(url).resource))
    const spotify_id = urls.map((url) => SPOTIFY_ALBUM.exec(url)?.[1]).find(Boolean) ?? null
    const apple = urls.map((url) => APPLE_ALBUM.exec(url)?.[1]).find(Boolean)
    const title = editionTitle(release)
    if (!title || (!spotify_id && !apple)) continue

    const day = FULL_DAY.test(str(release.date)) ? str(release.date) : released_on
    // Le même jour sous deux noms, c'est une traduction ; une réédition sort plus tard.
    const known = online.find(
      (disc) => sameTitle(disc, { title }) || daysApart(disc.onlineSince, day) <= 14,
    )
    if (known) {
      known.spotify_id ??= spotify_id
      known.apple_music_id ??= apple ? Number(apple) : null
      continue
    }
    online.push({
      mbid: online.length === 0 ? id : str(release.id),
      title,
      kind,
      // « [12:00] » de LOONA, sorti en 2020, est revenu en ligne en 2025 : c'est un disque de 2020.
      released_on: isKnownDay && sameTitle({ title: name }, { title }) ? firstDay : day,
      spotify_id,
      apple_music_id: apple ? Number(apple) : null,
      onlineSince: day,
    })
  }
  if (online.length > 0) return online.map(({ onlineSince: _, ...disc }) => disc)
  // Un album dont personne n'a noté l'adresse reste un album : sans lui, il manquait « NEVER SAY
  // NEVER » à ZEROBASEONE. Un single sans adresse n'est souvent qu'une promo, et une fiche sans
  // jour un brouillon.
  return kind !== 'single' && FULL_DAY.test(firstDay)
    ? [
        {
          mbid: id,
          title: name,
          kind,
          released_on,
          spotify_id: null,
          apple_music_id: null,
        },
      ]
    : []
}

/** Un clip ou une sortie qu'on connaît déjà : son titre et son jour. */
export interface KnownSong {
  title: string
  day: string
}

/**
 * Un nom ne prouve rien : des NOMAD, il y en a partout. C'est bien lui si l'un de ses
 * disques porte le titre d'un clip qu'on a déjà, et qu'il est sorti dans les mêmes jours.
 */
export function isSameArtist(songs: readonly KnownSong[], releases: readonly unknown[]): boolean {
  return releases.some((raw) => {
    const { title, date } = obj(raw)
    const day = str(date)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
    // « 범 (BEOM) » de B:DAWN est « BEOM » chez Apple.
    const names = [str(title), ...str(title).split(/[()]/)].filter((n) => normalize(n).length >= 2)
    return songs.some(
      (song) =>
        daysApart(song.day, day) <= 14 && names.some((name) => sameTitle(song, { title: name })),
    )
  })
}

type Read = typeof mbFetch
type Links = Record<string, string>

async function readReleases(artist: string, read: Read): Promise<unknown[]> {
  const releases: unknown[] = []
  for (;;) {
    const answer = await read(
      `/release?artist=${artist}&inc=url-rels+release-groups&status=official&type=album|ep|single&limit=${PAGE}&offset=${releases.length}&fmt=json`,
    )
    // Sans réponse, on ne sait rien : surtout ne pas conclure « aucun disque ».
    if (!answer) throw new Error('fiche disparue de MusicBrainz')
    const page = obj(answer)
    const rows = list(page.releases)
    releases.push(...rows)
    if (rows.length === 0 || releases.length >= Number(page['release-count'] ?? 0)) return releases
  }
}

interface Group {
  id: string
  name: string
  name_aliases: string[] | null
  links: Links
  mbid: string | null
}

/** Ils acceptent cent adresses par demande ; la moitié garde une adresse raisonnable. */
const URLS_PER_READ = 50

/** Un artiste chez eux ; `isKorean` quand sa fiche le dit. */
interface Found {
  mbid: string
  isKorean: boolean
}

const spotifyPageOf = ({ links }: Group) => {
  const id = parseSpotifyArtistId(links.spotify)
  return id ? `https://open.spotify.com/artist/${id}` : null
}

/**
 * Son compte Instagram, écrit comme MusicBrainz l'écrit. Pas sa chaîne YouTube : celle de KISEO
 * est aussi celle d'IHOTEU, un autre groupe de la maison.
 */
function instagramOf({ links }: Group): string | null {
  const user = /instagram\.com\/([\w.]+)/.exec(links.instagram ?? '')?.[1]
  return user ? `https://www.instagram.com/${user.toLowerCase()}/` : null
}

/** À qui mène chaque adresse, cinquante à la fois. Celle de plusieurs artistes ne dit rien. */
async function artistsByAddress(
  addresses: readonly string[],
  read: Read,
): Promise<Map<string, Found>> {
  const found = new Map<string, Found>()
  for (let i = 0; i < addresses.length; i += URLS_PER_READ) {
    const resources = addresses
      .slice(i, i + URLS_PER_READ)
      .map((address) => `resource=${encodeURIComponent(address)}`)
    const page = obj(await read(`/url?${resources.join('&')}&inc=artist-rels&fmt=json`))
    // Une seule adresse : la réponse n'est pas une liste, c'est l'adresse elle-même.
    for (const url of page.resource ? [page] : list(page.urls).map(obj)) {
      const artists = list(url.relations).map((relation) => obj(obj(relation).artist))
      const [{ id, country } = {}] = artists
      if (!id || artists.some((artist) => artist.id !== id)) continue
      found.set(str(url.resource), { mbid: str(id), isKorean: country === 'KR' })
    }
  }
  return found
}

/**
 * Dans l'ordre où l'on veut les voir : jamais lus d'abord, les plus suivis sur KStage
 * puis les plus connus sur YouTube ; ensuite, ceux qui attendent depuis le plus longtemps.
 */
async function groupsToRead(supabase: ServiceClient, units: readonly SubUnit[]): Promise<Group[]> {
  const [groups, interest] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('groups')
        .select('id, name, name_aliases, links, mbid, discs_checked_at')
        .not('image_url', 'is', null)
        .is('part_of', null)
        .order('id')
        .range(from, to),
    ),
    byInterest(supabase),
  ])
  const recent = new Date(Date.now() - REST_DAYS * 86_400_000).toISOString()
  // Une sous-unité, une fois que la fiche de son groupe y a mené.
  return [...groups, ...units.filter(({ mbid }) => mbid)]
    .filter(({ discs_checked_at }) => !discs_checked_at || discs_checked_at < recent)
    .toSorted(
      (a, b) =>
        (a.discs_checked_at ?? '').localeCompare(b.discs_checked_at ?? '') || interest(a, b),
    )
    .map((group) => ({ ...group, links: (group.links ?? {}) as Links }))
}

/**
 * À défaut de lien, par ses noms, avec un disque pour preuve. WayV s'y appelle « 威神V », et
 * Minnie n'arrive que quatrième, derrière Memphis Minnie : le rang ne dit rien.
 */
async function artistByName(
  group: Group,
  songs: readonly KnownSong[],
  read: Read,
): Promise<string | null> {
  if (songs.length === 0) return null
  const names = [group.name, ...(group.name_aliases ?? [])].slice(0, 3)
  const query = names
    .map((name) => `"${name.replace(/["\\]/g, ' ')}"`)
    .flatMap((name) => [`artist:${name}`, `alias:${name}`])
    .join(' OR ')
  const found = await read(`/artist?query=${encodeURIComponent(query)}&limit=50&fmt=json`)
  const namesakes = artistsNamed(found, names, 0).toSorted(
    (a, b) => Number(b.country === 'KR') - Number(a.country === 'KR'),
  )
  for (const { id } of namesakes.slice(0, 5)) {
    if (await sangOurs(id, songs, read)) return id
  }
  return null
}

/** Ses disques chez Apple Music : Young K en a neuf, et pas un clip chez nous. */
async function appleDiscs(supabase: ServiceClient, groupId: string): Promise<KnownSong[]> {
  const { data, error } = await supabase
    .from('apple_albums')
    .select('title, released_on')
    .eq('group_id', groupId)
    .limit(200)
  if (error) throw error
  return data.map(({ title, released_on }) => ({ title, day: released_on }))
}

async function sangOurs(mbid: string, songs: readonly KnownSong[], read: Read): Promise<boolean> {
  const page = obj(await read(`/release?artist=${mbid}&status=official&limit=${PAGE}&fmt=json`))
  return isSameArtist(songs, list(page.releases))
}

export async function knownSongs(
  supabase: ServiceClient,
  group: { id: string; name: string },
): Promise<KnownSong[]> {
  const { data, error } = await supabase
    .from('events')
    .select('type, title, start_at')
    .eq('group_id', group.id)
    .in('type', ['mv', 'release'])
    .eq('hidden', false)
    .limit(200)
  if (error) throw error
  return data.map(({ type, title, start_at }) => ({
    title:
      type === 'mv'
        ? displaySongTitle(title, group.name)
        : creditOf({ title, groupName: group.name }).album,
    day: start_at.slice(0, 10),
  }))
}

export interface DiscographyResult {
  /** Artistes lus. */
  read: number
  /** Disques nouveaux. */
  added: string[]
  removed: number
  /** Liens d'écoute ou de réseaux trouvés au passage. */
  linked: string[]
  unknown: string[]
  /** Leur lien Spotify semble mener à un autre artiste. */
  doubtful: string[]
  error: string | null
}

/** Relit les disques des artistes qui attendent depuis le plus longtemps. */
export async function refreshDiscographies(
  supabase: ServiceClient,
  { read = mbFetch, budgetMs = TIME_BUDGET_MS }: { read?: Read; budgetMs?: number } = {},
): Promise<DiscographyResult> {
  const units = await loadSubUnits(supabase)
  const groups = await groupsToRead(supabase, units)
  const result: DiscographyResult = {
    read: 0,
    added: [],
    removed: 0,
    linked: [],
    unknown: [],
    doubtful: [],
    error: null,
  }
  const startedAt = Date.now()
  const unread = groups.filter((group) => !group.mbid)
  const byAddress = await artistsByAddress(
    unread.flatMap((group) => [spotifyPageOf(group) ?? [], instagramOf(group) ?? []].flat()),
    read,
  )
  let failures = 0
  for (const group of groups) {
    if (Date.now() - startedAt > budgetMs) break
    try {
      const bySpotify = byAddress.get(spotifyPageOf(group) ?? '') ?? null
      const byAccount = byAddress.get(instagramOf(group) ?? '') ?? null
      await refreshOne(supabase, group, { bySpotify, byAccount }, read, result)
      const own = units.filter(({ main, mbid }) => main === group.id && !mbid)
      if (own.length > 0) await linkUnits(supabase, group, own, read, result)
      failures = 0
    } catch (e) {
      result.error = `${group.name} : ${e instanceof Error ? e.message : String(e)}`
      if (++failures >= MAX_FAILURES) break
    }
  }
  return result
}

/** « EMP » chez eux, « ZEROBASEONE EMP » sur le wiki : avec et sans le nom du groupe. */
function unitKeys(names: readonly string[], group: Group): string[] {
  const homes = [group.name, ...(group.name_aliases ?? [])].map(normalize).filter(Boolean)
  // « MOON SUA × SIYOON » est « Moon Sua X Siyoon ».
  return names
    .map((name) => normalize(name.replaceAll('×', 'x')))
    .flatMap((name) => {
      const home = homes.find((one) => name.startsWith(one) && name !== one)
      return home ? [name, name.slice(home.length)] : [name]
    })
}

/** En coréen ou en lettres latines. */
const READABLE = /^[\x20-\x7e가-힣]*[a-z가-힣][\x20-\x7e가-힣]*$/i

/** La fiche d'un groupe mène à celles de ses sous-unités : leur numéro, leurs liens, leur nom court. */
async function linkUnits(
  supabase: ServiceClient,
  group: Group,
  units: readonly SubUnit[],
  read: Read,
  result: DiscographyResult,
): Promise<void> {
  if (!group.mbid) return
  const { relations } = obj(await read(`/artist/${group.mbid}?inc=artist-rels&fmt=json`))
  for (const relation of list(relations).map(obj)) {
    if (relation.type !== 'subgroup' || relation.direction !== 'backward') continue
    const { id, name, 'sort-name': sortName } = obj(relation.artist)
    const theirs = unitKeys([str(name), str(sortName)], group)
    const unit = units.find((one) =>
      unitKeys([one.name, ...one.name_aliases], group).some((key) => theirs.includes(key)),
    )
    if (!unit) continue
    const page = obj(await read(`/artist/${str(id)}?inc=url-rels+aliases&fmt=json`))
    const known = extractLinks(page)
    // « 첸백시 », « TaeTiSeo » : ce que les fans tapent, et ce que les titres disent.
    const names = [str(name), str(sortName), ...list(page.aliases).map((one) => str(obj(one).name))]
      .filter((one) => READABLE.test(one))
      .filter((one) => !bearsName([unit.name, ...unit.name_aliases, group.name], one))
      .filter((one, i, all) => all.findIndex((other) => bearsName([other], one)) === i)
    const { error } = await supabase
      .from('groups')
      .update({
        mbid: str(id),
        links: { ...known, ...unit.links },
        name_aliases: [...unit.name_aliases, ...names],
      })
      .eq('id', unit.id)
    if (error) throw error
    result.linked.push(`${unit.name} : ${['mbid', ...Object.keys(known)].join(', ')}`)
  }
}

async function refreshOne(
  supabase: ServiceClient,
  group: Group,
  { bySpotify, byAccount }: { bySpotify: Found | null; byAccount: Found | null },
  read: Read,
  result: DiscographyResult,
): Promise<void> {
  // Son compte Instagram est sur la fiche : c'est lui. NAZE n'a sorti qu'un EP à son
  // nom, dont aucun de nos clips ne porte le titre, et passait pour inconnu.
  let mbid = group.mbid ?? byAccount?.mbid ?? (bySpotify?.isKorean ? bySpotify.mbid : null)
  if (!group.mbid && byAccount && bySpotify && bySpotify.mbid !== byAccount.mbid)
    result.doubtful.push(group.name)
  if (!mbid) {
    // Notre lien peut être celui d'un homonyme : « Puzzle » menait à un Américain, « A.C.E »
    // à un duo japonais. Une fiche qui n'est pas coréenne doit porter l'un de nos disques.
    const songs = [
      ...(await knownSongs(supabase, group)),
      ...(await appleDiscs(supabase, group.id)),
    ]
    if (bySpotify) {
      if (await sangOurs(bySpotify.mbid, songs, read)) mbid = bySpotify.mbid
      else result.doubtful.push(group.name)
    }
    mbid ??= await artistByName(group, songs, read)
  }
  const checked: { discs_checked_at: string; mbid?: string; links?: Json } = {
    discs_checked_at: new Date().toISOString(),
  }

  if (!mbid) result.unknown.push(group.name)
  else {
    if (!group.mbid) checked.mbid = mbid
    // Sans lien Spotify, il lui en manque sans doute d'autres : sa fiche les a.
    if (!group.mbid && !bySpotify) {
      const known = extractLinks(await read(`/artist/${mbid}?inc=url-rels&fmt=json`))
      const missing = Object.keys(known).filter((key) => !group.links[key])
      if (missing.length > 0) {
        // Un lien déjà choisi n'est jamais remplacé.
        checked.links = { ...known, ...group.links }
        result.linked.push(`${group.name} : ${missing.join(', ')}`)
      }
    }
    const discs = parseDiscs(await readReleases(mbid, read))
    await saveDiscs(supabase, group, discs, result)
    result.read += 1
  }

  const { error } = await supabase.from('groups').update(checked).eq('id', group.id)
  if (error) throw error
}

async function saveDiscs(
  supabase: ServiceClient,
  group: Group,
  discs: readonly Disc[],
  result: DiscographyResult,
): Promise<void> {
  const { data, error } = await supabase.from('discs').select('mbid').eq('group_id', group.id)
  if (error) throw error
  const before = new Set(data.map((disc) => disc.mbid))

  if (discs.length > 0) {
    const { error: writeError } = await supabase.from('discs').upsert(
      discs.map((disc) => ({ ...disc, group_id: group.id })),
      { onConflict: 'group_id,mbid' },
    )
    if (writeError) throw writeError
  }
  for (const disc of discs) {
    if (!before.has(disc.mbid)) result.added.push(`${group.name} : ${disc.title}`)
  }

  // Tout disparaît d'un coup : une panne chez eux, pas une discographie effacée.
  const gone =
    discs.length > 0 ? [...before].filter((mbid) => !discs.some((disc) => disc.mbid === mbid)) : []
  if (gone.length > 0) {
    const { error: deleteError } = await supabase
      .from('discs')
      .delete()
      .eq('group_id', group.id)
      .in('mbid', gone)
    if (deleteError) throw deleteError
    result.removed += gone.length
  }
}
