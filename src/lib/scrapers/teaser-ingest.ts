import { displayEventTitle } from '@/lib/events/title'
import type { ServiceClient } from '@/lib/supabase/service'
import { ingestComebacks, type ParsedComeback } from './comeback-ingest'
import { songTitleKey } from './song-key'
import type { Teaser } from './teasers'

/** Deux annonces de la même sortie à moins de trois jours : la même. */
const SAME_RELEASE_DAYS = 3
/** Un premier trailer sort rarement plus de deux mois avant l'album. */
const TEASING_DAYS = 60
const DAY_MS = 86_400_000

export interface UpcomingRelease {
  title: string
  start_at: string
}

/**
 * Le teaser à proposer pour une sortie : le plus récent de ceux qui parlent d'elle.
 * Un teaser daté se reconnaît à sa date ; sans date, il faut le même titre, ou que
 * le groupe n'ait qu'une seule sortie en vue.
 */
export function teaserFor(
  release: UpcomingRelease,
  teasers: readonly Teaser[],
  isOnlyRelease: boolean,
): Teaser | null {
  const start = Date.parse(release.start_at)
  // « ONF 10th Mini Album – NOCTURNE (2027) » et « NOCTURNE » sont la même sortie.
  const key = songTitleKey(displayEventTitle(release.title, null, null, 'release'))
  const about = teasers.filter((t) => {
    if (t.release) {
      return Math.abs(Date.parse(t.release.startAt) - start) <= SAME_RELEASE_DAYS * DAY_MS
    }
    const before = start - Date.parse(t.publishedAt)
    if (before < 0 || before > TEASING_DAYS * DAY_MS) return false
    return isOnlyRelease || songTitleKey(t.title) === key
  })
  return about.toSorted((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0] ?? null
}

/** Crée les sorties annoncées par un teaser daté, puis relie chaque sortie à son teaser. */
export async function recordTeasers(
  supabase: ServiceClient,
  found: readonly { sourceId: string; teaser: Teaser }[],
  now: Date = new Date(),
) {
  const summary = { teasers: found.length, dated: 0, inserted: 0, linked: 0 }
  if (found.length === 0) return summary

  const slugs = [...new Set(found.map((f) => f.teaser.groupSlug))]
  const { data: groups, error } = await supabase
    .from('groups')
    .select('id, slug, name')
    .in('slug', slugs)
  if (error) throw new Error(`recordTeasers groups: ${error.message}`)

  const nowIso = now.toISOString()
  const bySource = new Map<string, ParsedComeback[]>()
  for (const { sourceId, teaser } of found) {
    if (!teaser.release || teaser.release.startAt <= nowIso) continue
    summary.dated++
    const list = bySource.get(sourceId) ?? []
    list.push({
      artist: teaser.groupSlug, // `matchGroup` reconnaît le slug, qui est unique
      title: teaser.title,
      sourceUrl: teaser.videoUrl,
      startAt: teaser.release.startAt,
      status: teaser.release.hasTime ? 'confirmed' : 'tentative',
      imageUrl: teaser.imageUrl,
    })
    bySource.set(sourceId, list)
  }
  for (const [sourceId, entries] of bySource) {
    const result = await ingestComebacks(entries, sourceId, groups, supabase, {
      crossSourceDedupeDays: SAME_RELEASE_DAYS,
    })
    summary.inserted += result.inserted
  }

  const { data: releases, error: releasesError } = await supabase
    .from('events')
    .select('id, group_id, title, start_at, image_url, teaser_url')
    .eq('type', 'release')
    .eq('hidden', false)
    .gte('start_at', nowIso)
  if (releasesError) throw new Error(`recordTeasers releases: ${releasesError.message}`)

  for (const group of groups) {
    const upcoming = releases.filter((r) => r.group_id === group.id)
    const teasers = found.map((f) => f.teaser).filter((t) => t.groupSlug === group.slug)
    for (const release of upcoming) {
      const teaser = teaserFor(release, teasers, upcoming.length === 1)
      if (!teaser || teaser.videoUrl === release.teaser_url) continue
      const { error: linkError } = await supabase
        .from('events')
        .update({
          teaser_url: teaser.videoUrl,
          image_url: release.image_url ?? teaser.imageUrl,
        })
        .eq('id', release.id)
      if (linkError) console.error(`teaser link ${release.id}: ${linkError.message}`)
      else summary.linked++
    }
  }
  return summary
}
