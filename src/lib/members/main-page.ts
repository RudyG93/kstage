// Une personne, une page. Ses fiches dans ses autres groupes y mènent (`canonical_id`).

export interface PlaceGroup {
  is_solo: boolean
  /** Le groupe de cette sous-unité. */
  part_of: string | null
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
  /** En retrait de ce groupe-là : il n'y chante plus, ou il fait son service. */
  on_hiatus: boolean
  group: PlaceGroup
}

/** Où la chercher, du mieux au pire. */
function rankOf({ status, group }: Seated): number {
  // Sans image, sa page n'est pas publiée : l'y renvoyer la ferait disparaître.
  if (!group.image_url) return 5
  if (group.is_solo) return 0
  // SISTAR s'est séparé, SISTAR19 a chanté après : Bora reste de SISTAR.
  if (group.part_of) return 4
  if (status !== 'active' || group.disbanded_on) return 3
  return group.on_hiatus ? 2 : 1
}

/**
 * À égalité, là où elle n'est pas en retrait : Winwin est de WayV plus que de NCT 127. Puis le
 * groupe d'origine : Momo est de TWICE avant d'être de MISAMO.
 */
export const byMainPage = (a: Seated, b: Seated) =>
  rankOf(a) - rankOf(b) ||
  Number(a.on_hiatus) - Number(b.on_hiatus) ||
  (a.group.debut_date ?? '9999').localeCompare(b.group.debut_date ?? '9999')

/**
 * Pur : les pages restées dans un ancien groupe. Zhang Hao se trouvait chez ZEROBASEONE, qu'il a
 * quitté, et Wonyoung allait se trouver chez IZ*ONE, séparé depuis 2021 : la fiche la plus ancienne
 * gardait la page (2027-01-02). Elle ne bouge que pour mieux, pas pour un service militaire.
 */
export function pagesToMove<P extends Seated>(places: readonly P[]): { from: P; to: P }[] {
  const byId = new Map(places.map((place) => [place.id, place]))
  const aboveOf = ({ canonical_id }: P) => (canonical_id ? byId.get(canonical_id) : undefined)
  const mainOf = (place: P): P => {
    let main = place
    for (let above = aboveOf(main); above && above !== place; above = aboveOf(main)) main = above
    return main
  }
  return [...Map.groupBy(places, mainOf)].flatMap(([from, hers]) => {
    // Une fiche menait à celle d'ASTRO, qui menait à la page de MJ : droit au but.
    const lost = hers.filter((place) => aboveOf(place) && aboveOf(place) !== from)
    const [to] = hers.toSorted(byMainPage)
    return [
      ...lost.map((place) => ({ from: place, to: from })),
      ...(rankOf(to) < rankOf(from) ? [{ from, to }] : []),
    ]
  })
}
