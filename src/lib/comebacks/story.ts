import type { DiscKind } from '@/lib/discs/merge'
import { kstDayKey } from '@/lib/events/date'
import { creditOf } from '@/lib/events/listen'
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

interface Release {
  title: string
  start_at: string
  status: string
  teaser_url: string | null
}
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
export const STAGE_DAYS = { before: 2, after: 35 }
/** Une victoire, elle, nomme sa chanson : elle peut venir bien plus tard. */
export const WIN_DAYS = 90
const DAY_MS = 86_400_000
const daysAfter = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * DAY_MS).toISOString()

/** Les chansons de cette sortie. */
function songsOf(release: Release, groupName: string, notes: ReleaseNotes | null): Set<string> {
  const titles = [
    ...(notes?.tracks.map(({ title }) => title) ?? []),
    ...(notes?.title_tracks ?? []),
    creditOf({ title: release.title, groupName }).album,
  ]
  return new Set(titles.map((title) => songTitleKey(title)).filter(Boolean))
}

/**
 * Ce clip est-il de cette sortie ? Le wiki le cite, ou la chanson est sur le disque. Sinon, un
 * clip du groupe paru le même jour, à un jour près : la règle de /comebacks.
 */
export function isClipOf(
  clip: Clip,
  release: Release,
  groupName: string,
  notes: ReleaseNotes | null,
): boolean {
  const apart = Math.abs(Date.parse(clip.start_at) - Date.parse(release.start_at)) / DAY_MS
  if (apart > SONG_DAYS) return false
  const video = extractYouTubeId(clip.source_url)
  if (video && notes?.videos.some(({ id }) => id === video)) return true
  if (songsOf(release, groupName, notes).has(songTitleKey(clip.title, groupName))) return true
  const daysBetween =
    Math.abs(Date.parse(kstDayKey(clip.start_at)) - Date.parse(kstDayKey(release.start_at))) /
    DAY_MS
  return clip.mv_kind === 'main' && daysBetween <= 1
}

/** Ni un teaser ni un clip : la même chanson sans image, ou filmée par une seule caméra. */
const NOISE = /fancam|\bshorts?\b|\b(?:moving|fix) ver|\baudio\b|^track list$/i
const TEASING = /teaser|trailer|preview|coming soon|medley|\bd-\d/i

export function buildStory<
  Mv extends Clip & { slug: string | null },
  Stage extends { start_at: string },
  Win extends { kst_day: string; winner_song: string | null },
>({
  release,
  groupName,
  notes,
  clips,
  stages,
  wins,
  nextReleaseAt,
}: {
  release: Release
  groupName: string
  notes: ReleaseNotes | null
  clips: readonly Mv[]
  stages: readonly Stage[]
  wins: readonly Win[]
  /** Dès la sortie suivante, les passages parlent d'elle. */
  nextReleaseAt: string | null
}): Story<Mv, Stage, Win> {
  const songs = songsOf(release, groupName, notes)
  const titleKeys = new Set(notes?.title_tracks.map((title) => normalize(title)))
  const releaseDay = kstDayKey(release.start_at)

  const isTitleClip = (clip: Mv) =>
    [...titleKeys].some((key) => songTitleKey(clip.title, groupName) === key)
  const own = clips
    .filter((clip) => isClipOf(clip, release, groupName, notes))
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
      : own.find((mv) => mv.slug && songTitleKey(mv.title, groupName) === key)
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

  const stagesEnd = [daysAfter(release.start_at, STAGE_DAYS.after)]
  if (nextReleaseAt) stagesEnd.push(daysAfter(nextReleaseAt, -STAGE_DAYS.before))
  const until = stagesEnd.sort()[0]
  const from = daysAfter(release.start_at, -STAGE_DAYS.before)
  const ownStages = stages.filter(({ start_at }) => start_at >= from && start_at < until)

  const ownWins = wins.filter(({ kst_day, winner_song }) => {
    if (kst_day < kstDayKey(from)) return false
    // Sans liste de titres, la chanson ne prouve rien : on s'en tient à la période.
    if (winner_song && notes && notes.tracks.length > 0) return songs.has(songTitleKey(winner_song))
    return kst_day < kstDayKey(until)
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

  return {
    tracks,
    clips: own,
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
