import { formatDDay, relativeTime } from '@/lib/events/date'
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
  start_at: string
}

export function spotlightReason(
  release: SpotlightRelease,
  t: Translate,
  timeZone: string,
  nowMs: number = Date.now(),
): string {
  if (Date.parse(release.start_at) > nowMs) {
    const dday = formatDDay(release.start_at, timeZone, t, new Date(nowMs).toISOString())
    return t('Comeback · {dday}', { dday })
  }
  const when = relativeTime(release.start_at, t, nowMs)
  return release.type === 'mv' ? t('MV out · {when}', { when }) : t('Release · {when}', { when })
}

export function pickSpotlight<T extends { id: string; name: string }>(
  items: readonly T[],
  releases: ReadonlyMap<string, SpotlightRelease>,
  fans: ReadonlyMap<string, number>,
  t: Translate,
  timeZone: string,
  { limit = 5, nowMs }: { limit?: number; nowMs?: number } = {},
): { item: T; reason: string }[] {
  return items
    .flatMap((item) => {
      const release = releases.get(item.id)
      return release ? [{ item, release, fans: fans.get(item.id) ?? 0 }] : []
    })
    .sort((a, b) => b.fans - a.fans || a.item.name.localeCompare(b.item.name))
    .slice(0, limit)
    .map(({ item, release }) => ({ item, reason: spotlightReason(release, t, timeZone, nowMs) }))
}
