import type { Translate } from '@/lib/i18n/translate'

/**
 * Où en est un artiste. Séparé et en pause se LISENT (robot `group_status`) ; le
 * silence se compte depuis sa dernière sortie, et ne dit rien de plus : « En
 * pause » était affiché à tort sur tout groupe sans sortie depuis un an.
 */
export type ActivityStatus = 'active' | 'quiet' | 'dormant' | 'hiatus' | 'disbanded'

/** Large : service militaire, album, tournée. Douze mois entre deux sorties est courant. */
export const QUIET_AFTER_MONTHS = 12
export const DORMANT_AFTER_MONTHS = 24

const MONTH_MS = 30.44 * 86_400_000

/** Sa dernière sortie : moins de 12 mois, de 12 à 24, ou plus (ou aucune connue). */
export function activityStatus(
  lastReleaseAt: string | null | undefined,
  nowMs: number = Date.now(),
): 'active' | 'quiet' | 'dormant' {
  const ts = Date.parse(lastReleaseAt ?? '')
  if (Number.isNaN(ts)) return 'dormant'
  const months = (nowMs - ts) / MONTH_MS
  if (months < QUIET_AFTER_MONTHS) return 'active'
  return months < DORMANT_AFTER_MONTHS ? 'quiet' : 'dormant'
}

export interface Activity {
  status: ActivityStatus
  /** Année de la séparation, ou de la dernière sortie. */
  year: number | null
}

export function activityOf(
  group: { disbanded_on: string | null; on_hiatus: boolean },
  lastReleaseAt: string | null | undefined,
  nowMs: number = Date.now(),
): Activity {
  const yearOf = (date: string | null | undefined) => (date ? Number(date.slice(0, 4)) : null)
  if (group.disbanded_on) return { status: 'disbanded', year: yearOf(group.disbanded_on) }
  if (group.on_hiatus) return { status: 'hiatus', year: null }
  return { status: activityStatus(lastReleaseAt, nowMs), year: yearOf(lastReleaseAt) }
}

/** Ordre de l'annuaire : ceux qui sortent de la musique d'abord, les séparés à la fin. */
export const ACTIVITY_RANK: Record<ActivityStatus, number> = {
  active: 0,
  quiet: 1,
  hiatus: 2,
  dormant: 3,
  disbanded: 4,
}

/** Ce que dit la tuile. Rien pour un artiste en activité, ni quand on ne sait pas. */
export function activityLabel({ status, year }: Activity, t: Translate): string | null {
  if (status === 'hiatus') return t('On hiatus')
  if (status === 'active' || year === null) return null
  return status === 'disbanded'
    ? t('Disbanded {year}', { year })
    : t('Nothing since {year}', { year })
}
