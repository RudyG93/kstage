// Une personne, une page. Ses fiches dans ses autres groupes y mènent (`canonical_id`).

export interface PlaceGroup {
  is_solo: boolean
  debut_date: string | null
  disbanded_on: string | null
  on_hiatus: boolean
  image_url: string | null
}

/** Une personne dans un groupe. */
export interface Seated {
  id: string
  canonical_id: string | null
  status: string
  group: PlaceGroup
}

/** Où la chercher, du mieux au pire. */
function rankOf({ status, group }: Seated): number {
  // Sans image, sa page n'est pas publiée : l'y renvoyer la ferait disparaître.
  if (!group.image_url) return 4
  if (group.is_solo) return 0
  if (status !== 'active' || group.disbanded_on) return 3
  return group.on_hiatus ? 2 : 1
}

/** À égalité, le groupe d'origine : Momo est de TWICE avant d'être de MISAMO. */
export const byMainPage = (a: Seated, b: Seated) =>
  rankOf(a) - rankOf(b) ||
  (a.group.debut_date ?? '9999').localeCompare(b.group.debut_date ?? '9999')

/**
 * Pur : les pages restées dans un ancien groupe. Zhang Hao se trouvait chez ZEROBASEONE, qu'il a
 * quitté, et Wonyoung allait se trouver chez IZ*ONE, séparé depuis 2021 : la fiche la plus ancienne
 * gardait la page (2027-01-02). Elle ne bouge que pour mieux.
 */
export function pagesToMove<P extends Seated>(places: readonly P[]): { from: P; to: P }[] {
  const people = Map.groupBy(places, ({ id, canonical_id }) => canonical_id ?? id)
  return [...people].flatMap(([mainId, hers]) => {
    const from = hers.find(({ id }) => id === mainId)
    const [to] = hers.toSorted(byMainPage)
    return from && rankOf(to) < rankOf(from) ? [{ from, to }] : []
  })
}
