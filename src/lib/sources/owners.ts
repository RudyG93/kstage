export interface Channel {
  group_id: string | null
  channel_id: string | null
  url?: string
}

/** Une ligne de `members` : Rosé, chez BLACKPINK, renvoie à sa page à elle. */
export interface Person {
  id: string
  group_id: string
  canonical_id: string | null
}

/** Qui compose chaque artiste : une personne y est toujours sous sa fiche principale. */
export function teamsOf(people: readonly Person[]): Map<string, Set<string>> {
  const teams = new Map<string, Set<string>>()
  for (const { id, group_id, canonical_id } of people) {
    teams.set(group_id, (teams.get(group_id) ?? new Set()).add(canonical_id ?? id))
  }
  return teams
}

const keyOf = ({ channel_id, url }: Channel) => channel_id ?? (url ?? '').toLowerCase()

/**
 * À qui est chaque chaîne YouTube. Une chaîne que lisent plusieurs artistes est celle d'un label
 * (HYBE LABELS, SMTOWN), et n'est à aucun d'eux. Sauf s'ils ne sont que les membres de l'un
 * d'entre eux : Rosé, Jisoo et Lisa lisent la chaîne de BLACKPINK, qui reste celle de BLACKPINK.
 *
 * Le seul endroit qui en décide. Cette règle était écrite trois fois : corrigée le 31 décembre
 * pour les bandeaux, elle a laissé BLACKPINK à zéro abonné jusqu'au 2 janvier.
 */
export function channelOwners(
  sources: readonly Channel[],
  people: readonly Person[],
): (channel: Channel) => string | undefined {
  const teams = teamsOf(people)
  const isPartOf = (other: string, group: string) => {
    const team = teams.get(other)
    return team !== undefined && [...team].every((person) => teams.get(group)?.has(person))
  }

  const readers = new Map<string, Set<string>>()
  for (const source of sources) {
    if (!source.group_id) continue
    readers.set(keyOf(source), (readers.get(keyOf(source)) ?? new Set()).add(source.group_id))
  }
  return (channel) => {
    const all = [...(readers.get(keyOf(channel)) ?? [])]
    return all.find((one) => all.every((other) => other === one || isPartOf(other, one)))
  }
}
