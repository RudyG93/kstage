import { sharedCache } from '@/lib/cache'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { createPublicClient } from '@/lib/supabase/public'

// tripleS et Aria, NCT 127 et NCT DOJAEJUNG : le lien se lit dans les membres,
// personne n'a à le saisir ni à le tenir à jour.

export interface UnitGroup {
  id: string
  slug: string
  artist_slug: string | null
  name: string
  name_aliases: string[]
  image_url: string | null
  /** Son groupe, chez qui est rangé tout ce qu'elle sort. */
  part_of: string | null
}

interface Membership {
  id: string
  group_id: string
  canonical_id: string | null
  status: string
}

interface Band {
  id: string
  /** Son groupe, quand on l'a noté. */
  part_of: string | null
  disbanded_on: string | null
  on_hiatus: boolean
}

/**
 * Le groupe principal de chaque sous-unité : celui dont font partie TOUS ses
 * membres, et d'autres encore. Il suffit d'un membre extérieur pour que ce soit
 * un autre groupe, ou une collaboration.
 *
 * Et il chante encore : VIVIZ est née de GFRIEND, ARTMS de LOONA, sans en être des sous-unités.
 */
export function mainGroups(
  groups: readonly Band[],
  members: readonly Membership[],
): Map<string, string> {
  const bands = new Map(groups.map((group) => [group.id, group]))
  const people = new Map<string, Set<string>>()
  for (const { id, group_id, canonical_id, status } of members) {
    if (status === 'former' || !bands.has(group_id)) continue
    people.set(group_id, (people.get(group_id) ?? new Set()).add(canonical_id ?? id))
  }
  const isSinging = (id: string) => !bands.get(id)?.disbanded_on && !bands.get(id)?.on_hiatus
  const mainOf = new Map<string, string>()
  for (const [unit, few] of people) {
    if (few.size < 2) continue
    let size = few.size
    for (const [group, all] of people) {
      if (all.size <= size || !isSinging(group) || !few.isSubsetOf(all)) continue
      size = all.size
      mainOf.set(unit, group)
    }
  }
  for (const { id, part_of } of groups) if (part_of && bands.has(part_of)) mainOf.set(id, part_of)
  return mainOf
}

const getFamilies = sharedCache(
  async () => {
    const supabase = createPublicClient()
    const [groups, members] = await Promise.all([
      fetchAllRows((from, to) =>
        supabase
          .from('groups')
          .select(
            'id, slug, artist_slug, name, name_aliases, image_url, part_of, disbanded_on, on_hiatus',
          )
          .eq('is_solo', false)
          .order('name')
          .order('id')
          .range(from, to),
      ),
      fetchAllRows<Membership>((from, to) =>
        supabase
          .from('members')
          .select('id, group_id, canonical_id, status')
          .order('id')
          .range(from, to),
      ),
    ])
    const mainOf = mainGroups(groups, members)
    return groups
      .filter((g) => mainOf.has(g.id))
      .map((unit) => ({ unit, main: groups.find((g) => g.id === mainOf.get(unit.id))! }))
  },
  ['sub-units'],
  { revalidate: 3600, tags: ['groups'] },
)

/** Ses sous-unités ; et, s'il en est une lui-même, son nom et son groupe principal. */
export async function getFamily(
  groupId: string,
): Promise<{ units: UnitGroup[]; self: { unit: UnitGroup; main: UnitGroup } | null }> {
  const families = await getFamilies()
  return {
    units: families.filter(({ main }) => main.id === groupId).map(({ unit }) => unit),
    self: families.find(({ unit }) => unit.id === groupId) ?? null,
  }
}
