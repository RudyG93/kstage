import type { DiscKind } from '@/lib/discs/merge'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'
import { loadHomes } from '@/lib/members/homes'
import { bearsName, normalize } from '../group-match'
import { loadSubUnits } from '../sub-units'
import { fetchPagesUsing, type WikiPage } from './client'
import { infoboxField, linkTargets, parseWikiDate, stripMarkup } from './wikitext'

/** Un disque de Kpop Wiki, et sa page chez Spotify. */
export interface WikiDisc {
  title: string
  kind: DiscKind
  released_on: string
  spotify_id: string
  apple_music_id: number | null
}
/** Qui le chante, tel que le wiki nomme sa page : « Jimin (BTS) ». */
export interface CreditedDisc extends WikiDisc {
  artists: string[]
}

const SPOTIFY = /\{\{\s*Spotify\s*\|\s*([A-Za-z0-9]{22})\s*\}\}/i
/** « {{Apple Music|1597024421}} », parfois avec le nom devant : « happy-single/1501652967 ». */
const APPLE = /\{\{\s*Apple Music\s*\|(?:[^|{}]*\/)?(\d+)/i

/**
 * Des adresses notées sur le wiki, et que Spotify dit introuvables. À compléter à la main :
 * ses conditions interdisent qu'un robot ouvre ses pages.
 */
const GONE: ReadonlySet<string> = new Set([
  '1OfZxFJgP1iSUivDRJRzr7', // Gehlee, « Closer »
])

function kindOf(wikitext: string): DiscKind {
  if (!/\{\{\s*Infobox[ _]album/i.test(wikitext)) return 'single'
  return /\b(?:mini|ep)\b/i.test(infoboxField(wikitext, 'type') ?? '') ? 'ep' : 'album'
}

/**
 * Une page par disque, une adresse par version : « '''Night:'''<br>{{Spotify|…}} ». La
 * première est celle du disque ; les autres portent leur nom.
 */
export function parseDiscPage(page: WikiPage): CreditedDisc[] {
  const field = (name: string) => stripMarkup(infoboxField(page.wikitext, name) ?? '')
  const released_on = parseWikiDate(field('released'))
  const credit = infoboxField(page.wikitext, 'artist') ?? ''
  const linked = linkTargets(credit)
  const artists = linked.length > 0 ? linked : [stripMarkup(credit)].filter(Boolean)
  if (!released_on || artists.length === 0) return []

  const name = field('name') || page.title.replace(/\s*\([^)]*\)\s*$/, '')
  // « '''Day:''' … '''Night:''' … » : un texte, puis un nom et le texte qui le suit.
  const [first, ...rest] = (infoboxField(page.wikitext, 'services') ?? '').split(/'''(.+?)'''/)
  const versions = [{ label: '', text: first }]
  for (let i = 0; i < rest.length; i += 2) versions.push({ label: rest[i], text: rest[i + 1] })

  const discs: CreditedDisc[] = []
  for (const { label, text } of versions) {
    const spotify_id = SPOTIFY.exec(text)?.[1]
    if (!spotify_id || GONE.has(spotify_id)) continue
    const apple = APPLE.exec(text)?.[1]
    const version = label.replace(/[:\s]+$/, '') || 'version'
    discs.push({
      artists,
      title: discs.length === 0 ? name : `${name} (${version})`,
      kind: kindOf(page.wikitext),
      released_on,
      spotify_id,
      apple_music_id: apple ? Number(apple) : null,
    })
  }
  return discs
}

export interface WikiArtist {
  id: string
  names: string[]
  wikiPage: string | null
  /** Les groupes d'un soliste. */
  homes: string[]
  /** Ceux qui y sont encore. */
  members: { name: string; wikiPage: string | null }[]
  /** Ses numéros chez Apple Music : la preuve, quand le nom ne suffit pas. */
  albumIds: ReadonlySet<number>
  /** Le groupe de cette sous-unité : ses sorties vont chez lui. */
  unitOf?: string
}

/** « Jimin (BTS) » est le nôtre, « Jimin (15&) » non. */
export function isNamed(credit: string, artist: WikiArtist): boolean {
  if (credit === artist.wikiPage) return true
  // Une sous-unité, à sa page seulement : « Moon » est aussi une chanteuse.
  if (artist.unitOf || !bearsName(artist.names, credit)) return false
  const group = /\(([^)]*)\)$/.exec(credit)?.[1]
  return !group || artist.homes.some((home) => normalize(home) === normalize(group))
}

/** Les disques de cet artiste, parmi ceux du wiki. */
export function discsOfArtist(artist: WikiArtist, discs: readonly CreditedDisc[]): WikiDisc[] {
  // Un numéro Apple Music en commun : cette page du wiki est la sienne, quel que soit son nom.
  const proven = new Set(
    discs.flatMap(({ artists, apple_music_id }) =>
      artists.length === 1 && apple_music_id && artist.albumIds.has(apple_music_id) ? artists : [],
    ),
  )
  return discs
    .filter(({ artists }) => artists.some((name) => proven.has(name) || isNamed(name, artist)))
    .map(({ artists: _, ...disc }) => disc)
}

/** Le wiki en avait 2 192 le 2026-12-28. */
const MAX_PAGES = 6_000

export interface WikiDiscsResult {
  pages: number
  discs: number
  added: string[]
  removed: number
  error: string | null
}

/** Relit toutes les pages de disques du wiki, une quarantaine de demandes, et garde les nôtres. */
export async function refreshWikiDiscs(
  supabase: ServiceClient,
  read = () => fetchPagesUsing('Spotify', MAX_PAGES),
): Promise<WikiDiscsResult> {
  const [artists, saved, { pages, error }] = await Promise.all([
    ourArtists(supabase),
    fetchAllRows((from, to) =>
      supabase
        .from('wiki_discs')
        .select('group_id, spotify_id')
        .order('group_id')
        .order('spotify_id')
        .range(from, to),
    ),
    read(),
  ])
  const result: WikiDiscsResult = { pages: pages.length, discs: 0, added: [], removed: 0, error }

  const today = new Date().toISOString().slice(0, 10)
  const discs = pages.flatMap(parseDiscPage).filter((disc) => disc.released_on <= today)
  const rows = new Map<string, WikiDisc & { group_id: string }>()
  const keyOf = (row: { group_id: string; spotify_id: string }) =>
    `${row.group_id} ${row.spotify_id}`
  const known = new Set(saved.map(keyOf))
  for (const artist of artists) {
    for (const disc of discsOfArtist(artist, discs)) {
      const row = { ...disc, group_id: artist.id }
      // Deux pages du wiki citent le même disque : la première suffit.
      if (rows.has(keyOf(row))) continue
      rows.set(keyOf(row), row)
      if (!known.has(keyOf(row))) result.added.push(`${artist.names[0]} : ${disc.title}`)
    }
  }
  result.discs = rows.size

  if (rows.size > 0) {
    const { error: writeError } = await supabase
      .from('wiki_discs')
      .upsert([...rows.values()], { onConflict: 'group_id,spotify_id' })
    if (writeError) throw new Error(writeError.message)
  }
  // Une lecture coupée, ou la moitié qui disparaît : une panne chez eux, on n'efface rien.
  if (error || rows.size < known.size / 2) return result
  for (const { group_id, spotify_id } of saved.filter((row) => !rows.has(keyOf(row)))) {
    const { error: deleteError } = await supabase
      .from('wiki_discs')
      .delete()
      .eq('group_id', group_id)
      .eq('spotify_id', spotify_id)
    if (deleteError) throw new Error(deleteError.message)
    result.removed += 1
  }
  return result
}

export async function ourArtists(supabase: ServiceClient): Promise<WikiArtist[]> {
  const [groups, units, homes, albums] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('groups')
        .select('id, name, name_aliases, wiki_page, members(stage_name, wiki_page, status)')
        .is('part_of', null)
        .order('id')
        .range(from, to),
    ),
    loadSubUnits(supabase),
    loadHomes(supabase),
    fetchAllRows((from, to) =>
      supabase
        .from('apple_albums')
        .select('group_id, album_id')
        .order('group_id')
        .order('album_id')
        .range(from, to),
    ),
  ])
  const numbers = Map.groupBy(albums, ({ group_id }) => group_id)
  const albumIdsOf = (id: string) =>
    new Set((numbers.get(id) ?? []).map(({ album_id }) => album_id))
  return [
    ...groups.map(({ id, name, name_aliases, wiki_page, members }) => ({
      id,
      names: [name, ...(name_aliases ?? [])],
      wikiPage: wiki_page,
      homes: homes.get(id) ?? [],
      members: members
        .filter(({ status }) => status === 'active')
        .map(({ stage_name, wiki_page }) => ({ name: stage_name, wikiPage: wiki_page })),
      albumIds: albumIdsOf(id),
    })),
    ...units.map(({ id, name, name_aliases, wiki_page, main }) => ({
      id,
      names: [name, ...name_aliases],
      wikiPage: wiki_page,
      homes: [],
      members: [],
      albumIds: albumIdsOf(id),
      unitOf: main,
    })),
  ]
}
