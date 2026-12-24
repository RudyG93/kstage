import { formatDDay, relativeTime } from '@/lib/events/date'
import { displayEventTitle } from '@/lib/events/title'
import type { Translate } from '@/lib/i18n/translate'

/**
 * « Sous les projecteurs » : les artistes qui sortent quelque chose EN CE
 * MOMENT, du plus suivi au moins suivi sur YouTube. Une règle qui se dit en une
 * phrase, et que la page affiche.
 *
 * L'ancien calcul (proximité × 3 + récence × 2) ignorait la notoriété : un groupe
 * inconnu passait devant Stray Kids à deux jours près.
 */
export const SPOTLIGHT_PAST_DAYS = 14
export const SPOTLIGHT_NEXT_DAYS = 21

export interface SpotlightRelease {
  type: string
  title: string
  start_at: string
}

export interface SpotlightNews {
  /** « Love Riot » : ce qui sort, par son nom. */
  title: string
  /** « il y a 6 j », ou « J-3 » si c'est à venir. */
  when: string
  isClip: boolean
}

export function spotlightNews(
  release: SpotlightRelease,
  artist: string,
  t: Translate,
  timeZone: string,
  nowMs: number = Date.now(),
): SpotlightNews {
  const upcoming = Date.parse(release.start_at) > nowMs
  return {
    title: displayEventTitle(release.title, artist, null, release.type),
    when: upcoming
      ? formatDDay(release.start_at, timeZone, t, new Date(nowMs).toISOString())
      : relativeTime(release.start_at, t, nowMs),
    isClip: release.type === 'mv',
  }
}

export function pickSpotlight<T extends { id: string; name: string }>(
  items: readonly T[],
  releases: ReadonlyMap<string, SpotlightRelease>,
  fans: ReadonlyMap<string, number>,
  t: Translate,
  timeZone: string,
  { limit = 5, nowMs }: { limit?: number; nowMs?: number } = {},
): { item: T; news: SpotlightNews }[] {
  return items
    .flatMap((item) => {
      const release = releases.get(item.id)
      return release ? [{ item, release, fans: fans.get(item.id) ?? 0 }] : []
    })
    .sort((a, b) => b.fans - a.fans || a.item.name.localeCompare(b.item.name))
    .slice(0, limit)
    .map(({ item, release }) => ({
      item,
      news: spotlightNews(release, item.name, t, timeZone, nowMs),
    }))
}
