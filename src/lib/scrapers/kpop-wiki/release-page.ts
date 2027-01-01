import { isVariant } from '@/lib/discs/album-title'
import type { DiscKind } from '@/lib/discs/merge'
import type { WikiPage } from './client'
import { infoboxField, linkTargets, parseWikiDate, stripMarkup } from './wikitext'

// Ce qu'une page de Kpop Wiki dit d'une sortie : ses titres, le principal, ses vidéos. Pur.

export interface Track {
  title: string
  /** Le nom d'origine, quand le titre en porte deux : « 아찔해 » pour « Dizzy (아찔해) ». */
  original: string | null
  /** « feat. G-Dragon ». */
  credit: string | null
  seconds: number | null
}

/** Une vidéo citée par la page, avec ses mots : « MV teaser #2 », « Concept films: Day ». */
interface CitedVideo {
  id: string
  label: string
}

export interface ReleasePage {
  /** Le titre de la page, pour la citer. */
  page: string
  name: string
  artists: string[]
  kind: DiscKind
  /** Un remix, un concert, une bande originale : rien de neuf au calendrier. */
  isVariant: boolean
  /** « YYYY-MM-DD », en Corée. */
  day: string
  appleMusicId: number | null
  titleTracks: string[]
  tracks: Track[]
  videos: CitedVideo[]
}

const MAX_TRACKS = 40
const MAX_VIDEOS = 40

const withoutNotes = (wikitext: string) =>
  wikitext.replace(/<!--[\s\S]*?(?:-->|$)/g, '').replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/gi, '')

/** Le texte sous un titre « == … == », jusqu'au suivant. */
function section(wikitext: string, title: RegExp): string {
  const [, ...parts] = wikitext.split(/^(==[^=].*?==)\s*$/m)
  for (let i = 0; i < parts.length; i += 2) if (title.test(parts[i])) return parts[i + 1] ?? ''
  return ''
}

const ASIAN = /[가-힣\u3040-\u30ff\u4e00-\u9fff]/

/** Les parenthèses d'un titre, avec celles qu'elles contiennent : « (美완소년 (미완소년)) ». */
function glosses(title: string): string[] {
  const found: string[] = []
  let depth = 0
  let from = 0
  for (let i = 0; i < title.length; i++) {
    if (title[i] === '(' && depth++ === 0) from = i
    if (title[i] === ')' && depth > 0 && --depth === 0) found.push(title.slice(from, i + 1))
  }
  return found
}

/** « Take Me (하루만 더) (Inst.) » → « Take Me (Inst.) » et « 하루만 더 ». */
function splitNames(title: string): { title: string; original: string | null } {
  for (const gloss of glosses(title)) {
    const outside = title.replace(gloss, '').replace(/\s+/g, ' ').trim()
    if (ASIAN.test(gloss) && /[A-Za-z]/.test(outside) && !ASIAN.test(outside))
      return { title: outside, original: gloss.slice(1, -1).trim() }
  }
  return { title, original: null }
}

/** « "[[WDA]]" (feat. [[G-Dragon]]) - 2:54 ». Un guillemet manque parfois. */
function parseTrack(line: string): Track | null {
  const text = stripMarkup(line)
  const [, title, rest] =
    /^["“](.+?)["”](?=\s*(?:[([-]|–|$))(.*)$/.exec(text) ??
    /^["“]?([^"“”]+?)["”]?(\s*(?:[-–]\s*)?\d{1,2}:\d\d)$/.exec(text) ??
    []
  if (!title) return null
  const time = /(\d{1,2}):([0-5]\d)(?!.*\d:\d\d)/.exec(rest)
  return {
    ...splitNames(title.trim()),
    credit: /\(((?:feat|ft|with|prod)\b.*)\)/i.exec(rest)?.[1] ?? null,
    seconds: time ? Number(time[1]) * 60 + Number(time[2]) : null,
  }
}

/** Le premier disque de la liste : « ;CD », « ;DVD », « ;International » en ouvrent d'autres. */
function parseTracks(wikitext: string): Track[] {
  const lines = section(wikitext, /track\s?list|\btracks\b/i).split('\n')
  // Avant la sortie, une liste incomplète s'écrit avec des puces.
  const mark = lines.some((line) => /^#\s*["“]/.test(line)) ? /^#(?![#*:])/ : /^\*(?!\*)/
  const tracks: Track[] = []
  for (const line of lines) {
    if (/^(?:;|===)/.test(line) && tracks.length > 0) break
    const track = mark.test(line) ? parseTrack(line.slice(1).trim()) : null
    if (track) tracks.push(track)
  }
  return tracks.slice(0, MAX_TRACKS)
}

const QUOTED = /"([^"\n]+)"/g

/** « with "Key" and "Bubbly" serving as the album's title tracks ». */
function parseTitleTracks(wikitext: string): string[] {
  const lead = stripMarkup(wikitext.split(/^==[^=]/m)[0])
  const said =
    /\bwith\s+("[^\n]{1,200}?)\s+serving as [^.\n]{0,60}title tracks?/i.exec(lead) ??
    /title tracks?,?\s+(?:is\s+|are\s+|titled\s+)?("[^"\n]+"(?:\s+and\s+"[^"\n]+")?)/i.exec(lead) ??
    /("[^"\n]+")[^".\n]{0,40}\btitle track/i.exec(lead)
  return said
    ? [...said[1].matchAll(QUOTED)].map(([, title]) => splitNames(title.trim()).title)
    : []
}

const VIDEO_LINK =
  /\[https?:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{11})\S*\s*([^\]]*)\]/g

/** Les vidéos, dans l'ordre de la page. « #2 » reprend les mots du lien d'avant. */
function parseVideos(wikitext: string): CitedVideo[] {
  const videos = new Map<string, string>()
  // « == Music video == » raconte souvent le tournage, plus haut que les liens.
  const links =
    section(wikitext, /videos? links?/i) || section(wikitext, /official links|music video/i)
  for (const line of links.split('\n')) {
    let previous = ''
    // « Concept films: [… Day] / [… Night] » : ce qui précède vaut pour toute la ligne.
    const prefix = stripMarkup(/^[*:;\s]*([^[\n]*?):\s*\[/.exec(line)?.[1] ?? '')
    for (const [, id, words] of line.matchAll(VIDEO_LINK)) {
      const own = stripMarkup(words).replace(/^"(.*)"$/, '$1')
      const isNumber = /^#?\d+$/.test(own)
      const label = isNumber ? `${previous || prefix} ${own}`.trim() : own
      if (!isNumber) previous = own.replace(/\s*#?\d+$/, '')
      const full = prefix && !isNumber && label !== prefix ? `${prefix}: ${label}` : label
      if (!videos.has(id)) videos.set(id, full || prefix)
    }
  }
  return [...videos].slice(0, MAX_VIDEOS).map(([id, label]) => ({ id, label }))
}

function kindOf(wikitext: string): DiscKind {
  if (!/\{\{\s*Infobox[ _]album/i.test(wikitext)) return 'single'
  const type = infoboxField(wikitext, 'type') ?? ''
  if (/\bsingle\b/i.test(type)) return 'single'
  return /\b(?:mini|ep)\b/i.test(type) ? 'ep' : 'album'
}

/** Ce que dit la fiche quand le titre ne le dit pas : « Arirang », de BTS, « type = Remix ». */
const VARIANT_TYPE = /\b(?:remix|instrumental|live|ost|soundtrack)\b/i

/**
 * Une chanson d'un album a aussi sa page, au même jour : les treize titres de HEART OF WOMAN
 * seraient treize sorties, et « Heavy Serenade », la chanson, passait pour l'EP.
 */
const SONG = /\{\{\s*Infobox[ _]song\b/i

/** `null` : pas une page de sortie, ou sans jour précis. */
export function parseReleasePage({ title, wikitext }: WikiPage): ReleasePage | null {
  const text = withoutNotes(wikitext)
  if (SONG.test(text)) return null
  const field = (name: string) => stripMarkup(infoboxField(text, name) ?? '')
  const day = parseWikiDate(field('released'))
  const credit = infoboxField(text, 'artist') ?? ''
  const linked = linkTargets(credit)
  const artists = linked.length > 0 ? linked : [stripMarkup(credit)].filter(Boolean)
  if (!day || artists.length === 0) return null

  const name = (field('name') || title.replace(/\s*\([^)]*\)\s*$/, '')).replace(/[<>]/g, '')
  const apple = /\{\{\s*Apple Music\s*\|(?:[^|{}]*\/)?(\d+)/i.exec(text)?.[1]
  return {
    page: title,
    name,
    artists,
    kind: kindOf(text),
    isVariant: isVariant(name) || VARIANT_TYPE.test(field('type')),
    day,
    appleMusicId: apple ? Number(apple) : null,
    titleTracks: parseTitleTracks(text),
    tracks: parseTracks(text),
    videos: parseVideos(text),
  }
}
