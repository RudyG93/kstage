import type { DiscKind } from '@/lib/discs/merge'
import { kstDayKey } from '@/lib/events/date'
import { creditOf, isSameRelease, singerOf } from '@/lib/events/listen'
import type { MvEvent } from '@/lib/events/queries'
import { extractYouTubeId } from '@/lib/events/youtube-id'
import { normalize } from '@/lib/scrapers/group-match'
import type { Track } from '@/lib/scrapers/kpop-wiki/release-page'
import { songTitleKey } from '@/lib/scrapers/song-key'

// Un comeback raconté du premier teaser à la dernière victoire. Pur : tout vient déjà lu.

/** Ce que Kpop Wiki sait d'une sortie (table `release_pages`). */
export interface ReleaseNotes {
  wiki_page: string
  kind: DiscKind
  title_tracks: string[]
  tracks: Track[]
  videos: { id: string; label: string; published_at: string }[]
}

type SongList = Pick<ReleaseNotes, 'tracks' | 'title_tracks'>

interface Release {
  title: string
  start_at: string
  status: string
  teaser_url: string | null
}
export type Group = { name: string; artist_slug: string | null }
type Clip = Pick<MvEvent, 'title' | 'start_at' | 'source_url' | 'mv_kind'>

export interface ShownTrack extends Track {
  isTitleTrack: boolean
  /** La page de son clip. */
  mvSlug: string | null
}

export interface ShownVideo {
  id: string
  label: string
  /** « YYYY-MM-DD » en Corée. Inconnu pour un teaser que notre robot a trouvé seul. */
  day: string | null
}

export type MilestoneKind = 'teaser' | 'release' | 'stage' | 'win'
export interface Milestone {
  kind: MilestoneKind
  day: string
}

export interface Story<Mv, Stage, Win> {
  tracks: ShownTrack[]
  /** Le clip du morceau principal d'abord. */
  clips: Mv[]
  /** Sans clip chez nous, celui que cite le wiki : le solo d'un membre n'entre pas en base. */
  wikiClip: ShownVideo | null
  teasers: ShownVideo[]
  videos: ShownVideo[]
  stages: Stage[]
  wins: Win[]
  /** Dans l'ordre. Vide quand il n'y a que la date de sortie à dire. */
  milestones: Milestone[]
}

/** Un extrait sort jusqu'à trois mois avant l'album qui le reprend. */
export const SONG_DAYS = 100
/** Certains chantent le titre l'avant-veille de sa sortie, et rarement plus d'un mois après. */
const STAGE_DAYS = { before: 2, after: 35 }
/**
 * Un passage ou une victoire qui nomme sa chanson peut venir bien plus tard : « 15-LOVE » de
 * Hearts2Hearts, chantée fin août, est sur l'album de juin.
 */
export const NAMED_DAYS = 90
export const DAYS_BEFORE = STAGE_DAYS.before
const DAY_MS = 86_400_000
const daysAfter = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * DAY_MS).toISOString()

/** Les chansons de cette sortie. */
function songsOf(release: Release, group: Group, notes: ReleaseNotes | null): Set<string> {
  const titles = [
    ...(notes?.tracks.map(({ title }) => title) ?? []),
    ...(notes?.title_tracks ?? []),
    creditOf({ title: release.title, groupName: group.name }).album,
  ]
  return new Set(titles.map((title) => songTitleKey(title)).filter(Boolean))
}

/** « (Inst.) », « (feat. Teezo Touchdown) », « (Korean Ver.) » ne nomment pas la chanson. */
const VERSION = /^\s*(?:inst|feat|ft|with|prod)\b|\b(?:ver|version|remix|mix)\b/i
/** « Rude! (Japanese Ver.) », sur un single japonais : la télé coréenne chante l'originale. */
const OTHER_VERSION = /\((?:[^()]*\b)?(?:japanese|english|chinese|remix|inst)\b/i
/** « If l Die Tomorrow » : le diffuseur a mis un L à la place du i. */
const loose = (text: string) => normalize(text).replaceAll('l', 'i')

/** Tout ce qu'un diffuseur peut écrire : « Birthday Wish », « 긴 소원 ». */
function songNamesOf(
  release: Pick<Release, 'title'>,
  group: Group,
  notes: SongList | null,
): string[] {
  const titles = [
    ...(notes?.tracks.flatMap(({ title, original }) => [title, original ?? '']) ?? []),
    ...(notes?.title_tracks ?? []),
    creditOf({ title: release.title, groupName: group.name }).album,
  ]
  // « Ridin' (Can You Hear That) » : le nom, ou ce qui le suit entre parenthèses. Hors d'elles,
  // « With » est une chanson de RESCENE.
  const parts = titles
    .filter((title) => !OTHER_VERSION.test(title))
    .flatMap((title) => title.split(/[()]/).filter((part, i) => i % 2 === 0 || !VERSION.test(part)))
  return [...new Set(parts.map(loose))].filter((name) => name.length > 1)
}

const isNamed = (stageTitle: string, names: readonly string[]) =>
  names.some((name) => loose(stageTitle).includes(name))

/** « Sky Land, Star Land (하늘땅 별땅) » : la chanson a aussi ce nom, que d'autres écrivent seul. */
function otherNames(stageTitles: readonly string[], names: readonly string[]): string[] {
  return stageTitles
    .flatMap((title) => title.split(/ [-–|] /))
    .flatMap((part) => {
      const [, song, other] = /^(.+?)\s*\(([^()]+)\)$/.exec(part.trim()) ?? []
      return song && !VERSION.test(other) && names.includes(loose(song)) ? loose(other) : []
    })
    .filter((name) => name.length > 1)
}

/**
 * Ce clip est-il de cette sortie ? Le wiki le cite, ou la chanson est sur le disque. Sinon, un
 * clip du groupe paru le même jour, à un jour près : la règle de /comebacks.
 */
export function isClipOf(
  clip: Clip,
  release: Release,
  group: Group,
  notes: ReleaseNotes | null,
): boolean {
  const apart = Math.abs(Date.parse(clip.start_at) - Date.parse(release.start_at)) / DAY_MS
  if (apart > SONG_DAYS) return false
  const video = extractYouTubeId(clip.source_url)
  if (video && notes?.videos.some(({ id }) => id === video)) return true
  if (songsOf(release, group, notes).has(songTitleKey(clip.title, group.name))) return true
  return clip.mv_kind === 'main' && isSameRelease(clip, release, group)
}

/** « "Baby Angel" music video », « Official video ». */
export const MUSIC_VIDEO = /\b(?:music|official) video$/i
/** Ni un teaser ni un clip : la même chanson sans image, ou filmée par une seule caméra. */
const NOISE = /fancam|\bshorts?\b|\b(?:moving|fix) ver|\baudio\b|^track list$/i
const TEASING = /teaser|trailer|preview|coming soon|medley|\bd-\d/i

export function buildStory<
  Mv extends Clip & { slug: string | null },
  Stage extends { start_at: string; stage_title: string | null },
  Win extends { kst_day: string; winner_song: string | null },
>({
  release,
  group,
  notes,
  clips,
  stages,
  wins,
  neighbours,
}: {
  release: Release
  group: Group
  notes: ReleaseNotes | null
  clips: readonly Mv[]
  stages: readonly Stage[]
  wins: readonly Win[]
  /** Les sorties voisines : un passage va à la dernière qui contient sa chanson. */
  neighbours: readonly { release: Pick<Release, 'title' | 'start_at'>; notes: SongList | null }[]
}): Story<Mv, Stage, Win> {
  const songs = songsOf(release, group, notes)
  const titleKeys = new Set(notes?.title_tracks.map((title) => normalize(title)))
  const releaseDay = kstDayKey(release.start_at)

  const isTitleClip = (clip: Mv) =>
    [...titleKeys].some((key) => songTitleKey(clip.title, group.name) === key)
  const own = clips
    .filter((clip) => isClipOf(clip, release, group, notes))
    .toSorted(
      (a, b) =>
        Number(isTitleClip(b)) - Number(isTitleClip(a)) || b.start_at.localeCompare(a.start_at),
    )

  // « Angel Bite (Inst.) » a la même clé qu'« Angel Bite » : le clip va à la première.
  const linked = new Set<string>()
  const tracks = (notes?.tracks ?? []).map((track): ShownTrack => {
    const key = songTitleKey(track.title)
    const clip = linked.has(key)
      ? undefined
      : own.find((mv) => mv.slug && songTitleKey(mv.title, group.name) === key)
    if (clip) linked.add(key)
    return {
      ...track,
      isTitleTrack: titleKeys.has(normalize(track.title)),
      mvSlug: clip?.slug ?? null,
    }
  })

  const clipIds = new Set(own.map((clip) => extractYouTubeId(clip.source_url)))
  const shown = (notes?.videos ?? [])
    .filter(({ id, label }) => !clipIds.has(id) && !NOISE.test(label))
    .map(({ id, label, published_at }) => ({ id, label, day: kstDayKey(published_at) }))
    .toSorted((a, b) => a.day.localeCompare(b.day))
  const isTeaser = ({ day, label }: { day: string; label: string }) =>
    day < releaseDay || (day === releaseDay && TEASING.test(label))
  const teasers: ShownVideo[] = shown.filter(isTeaser)
  const latest = extractYouTubeId(release.teaser_url)
  if (latest && !clipIds.has(latest) && !teasers.some(({ id }) => id === latest))
    teasers.push({ id: latest, label: 'Teaser', day: null })

  const from = daysAfter(release.start_at, -STAGE_DAYS.before)
  const others = neighbours.map((other) => ({
    from: daysAfter(other.release.start_at, -STAGE_DAYS.before),
    names: songNamesOf(other.release, group, other.notes),
  }))
  // Sans nom de chanson, les passages parlent de la sortie du moment.
  const until = [
    daysAfter(release.start_at, STAGE_DAYS.after),
    ...others.filter((other) => other.from > from).map((other) => other.from),
  ].sort()[0]
  const isMember = singerOf(release.title, group)?.isMember ?? false
  const hasList = Boolean(notes?.tracks.length || notes?.title_tracks.length)
  const written = songNamesOf(release, group, notes)
  const names = [
    ...written,
    ...otherNames(
      stages.flatMap(({ stage_title }) => stage_title ?? []),
      written,
    ),
  ]
  // La vidéo nomme la chanson : EXO-KASE passait pour le solo de D.O., sorti le mois d'avant.
  const ownStages = stages.filter(({ start_at, stage_title }) => {
    if (start_at < from) return false
    if (!stage_title) return start_at < until && !isMember
    const homes = others.filter((other) => isNamed(stage_title, other.names))
    if (isNamed(stage_title, names))
      return (
        start_at < daysAfter(release.start_at, NAMED_DAYS) &&
        !homes.some((home) => home.from > from && home.from <= start_at)
      )
    return start_at < until && !isMember && !hasList && homes.length === 0
  })

  const ownWins = wins.filter(({ kst_day, winner_song }) => {
    if (kst_day < kstDayKey(from)) return false
    if (winner_song && songs.has(songTitleKey(winner_song))) return true
    // Une chanson d'une autre sortie, ou une sortie dont on ne connaît pas les titres.
    return !notes && !isMember && kst_day < kstDayKey(until)
  })

  const milestones: Milestone[] = [{ kind: 'release', day: releaseDay }]
  const firstTeaser = teasers.find(({ day }) => day !== null && day < releaseDay)?.day
  if (firstTeaser) milestones.push({ kind: 'teaser', day: firstTeaser })
  const firstStage = ownStages.map(({ start_at }) => start_at).sort()[0]
  if (firstStage) milestones.push({ kind: 'stage', day: kstDayKey(firstStage) })
  const firstWin = ownWins.map(({ kst_day }) => kst_day).sort()[0]
  if (firstWin) milestones.push({ kind: 'win', day: firstWin })
  const ORDER: MilestoneKind[] = ['teaser', 'release', 'stage', 'win']
  milestones.sort(
    (a, b) => a.day.localeCompare(b.day) || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind),
  )

  const cited = shown.filter(({ label }) => MUSIC_VIDEO.test(label))
  return {
    tracks,
    clips: own,
    wikiClip:
      own.length > 0
        ? null
        : (cited.find(({ label }) => names.some((name) => loose(label).includes(name))) ??
          cited[0] ??
          null),
    teasers,
    videos: shown.filter((video) => !isTeaser(video)),
    stages: ownStages,
    wins: ownWins,
    milestones: milestones.length > 1 ? milestones : [],
  }
}

/** Assez à montrer pour qu'un moteur de recherche y envoie quelqu'un. */
export const isWorthIndexing = (story: Story<unknown, unknown, unknown>) =>
  story.tracks.length + story.clips.length + story.teasers.length + story.videos.length > 0
