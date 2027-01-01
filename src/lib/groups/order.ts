import { ACTIVITY_RANK, activityOf } from './activity'

interface Ranked {
  id: string
  name: string
  disbanded_on: string | null
  on_hiatus: boolean
}

/**
 * Du plus suivi au moins suivi sur YouTube : l'annuaire, et le choix des groupes. Là, on classait
 * par nombre d'événements, et TWICE n'était pas dans les trente premiers (2027-01-02).
 */
export const byFame =
  (fans: ReadonlyMap<string, number>, lastReleases: ReadonlyMap<string, string>) =>
  (a: Ranked, b: Ranked): number => {
    const rank = (artist: Ranked) =>
      ACTIVITY_RANK[activityOf(artist, lastReleases.get(artist.id)).status]
    return (
      rank(a) - rank(b) ||
      (fans.get(b.id) ?? 0) - (fans.get(a.id) ?? 0) ||
      a.name.localeCompare(b.name)
    )
  }

/**
 * Pour choisir ses groupes : les groupes et les artistes sans groupe, puis les solistes qui en
 * ont un. Suivre BTS montre déjà ce que sort Jung Kook ; à onze, ils prenaient le tiers de
 * l'écran. Les plus confidentiels ferment la liste : on les trouve en cherchant.
 */
export function toPickFrom<T extends Ranked & { discreet: boolean }>(
  artists: readonly T[],
  compare: (a: T, b: T) => number,
  soloists: readonly { soloId: string }[],
): T[] {
  const inAGroup = new Set(soloists.map(({ soloId }) => soloId))
  return artists.toSorted(
    (a, b) =>
      Number(a.discreet) - Number(b.discreet) ||
      Number(inAGroup.has(a.id)) - Number(inAGroup.has(b.id)) ||
      compare(a, b),
  )
}
