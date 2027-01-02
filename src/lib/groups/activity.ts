import type { Translate } from '@/lib/i18n/translate'

/**
 * Où en est un artiste. Séparé et en pause se LISENT (robot `group_status`) ; le
 * silence se compte depuis sa dernière sortie, et ne dit rien de plus : « En
 * pause » était affiché à tort sur tout groupe sans sortie depuis un an.
 */
export type ActivityStatus = 'active' | 'quiet' | 'dormant' | 'hiatus' | 'disbanded'

/** Large : service militaire, album, tournée. Douze mois entre deux sorties est courant. */
const QUIET_AFTER_MONTHS = 12
const DORMANT_AFTER_MONTHS = 24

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

/**
 * Un soliste est en activité tant que son groupe l'est. Jung Kook, V, Jimin et Suga n'ont rien sorti
 * seuls depuis deux ans : ils fermaient la liste « populaires », derrière deux cents solistes, en
 * pleine tournée de BTS (2027-01-02).
 */
export function withHomeReleases(
  lastReleases: ReadonlyMap<string, string>,
  soloists: readonly { soloId: string; groupId: string }[],
): Map<string, string> {
  const latest = new Map(lastReleases)
  for (const { soloId, groupId } of soloists) {
    const theirs = lastReleases.get(groupId)
    if (theirs && theirs > (latest.get(soloId) ?? '')) latest.set(soloId, theirs)
  }
  return latest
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

/**
 * Ordre de l'annuaire : ceux dont on n'attend plus rien à la fin. Un an sans sortie ou une pause
 * ne font pas reculer : TWICE, quatrième de tous, tombait à la 194e place (2027-01-02).
 */
export const ACTIVITY_RANK: Record<ActivityStatus, number> = {
  active: 0,
  quiet: 0,
  hiatus: 0,
  dormant: 1,
  disbanded: 2,
}

/** Ce que dit la tuile. Rien pour un artiste en activité, ni quand on ne sait pas. */
export function activityLabel({ status, year }: Activity, t: Translate): string | null {
  if (status === 'hiatus') return t('On hiatus')
  if (status === 'active' || year === null) return null
  return status === 'disbanded'
    ? t('Disbanded {year}', { year })
    : t('Nothing since {year}', { year })
}
