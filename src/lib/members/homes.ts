import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'

/**
 * Les groupes de chaque soliste, rangés par `group_id` du soliste. La fiche d'un membre dans
 * son groupe mène à la sienne (`canonical_id`). Sans page à lui, elle mène à un autre de ses
 * groupes : WayV passait pour un soliste venu de SuperM (2027-01-02).
 */
export async function loadHomeGroups(
  supabase: ServiceClient,
): Promise<Map<string, { id: string; name: string }[]>> {
  const members = await fetchAllRows((from, to) =>
    supabase
      .from('members')
      .select('id, group_id, canonical_id, groups!inner(name, is_solo)')
      .order('id')
      .range(from, to),
  )
  const pageOf = new Map(
    members.flatMap(({ id, group_id, groups }) => (groups.is_solo ? [[id, group_id]] : [])),
  )
  const homes = new Map<string, { id: string; name: string }[]>()
  for (const { group_id, canonical_id, groups } of members) {
    const soloist = canonical_id && pageOf.get(canonical_id)
    if (!soloist || soloist === group_id) continue
    homes.set(soloist, [...(homes.get(soloist) ?? []), { id: group_id, name: groups.name }])
  }
  return homes
}

/** Les mêmes, par leur nom : ce qu'un titre de vidéo peut écrire. */
export async function loadHomes(supabase: ServiceClient): Promise<Map<string, string[]>> {
  const homes = await loadHomeGroups(supabase)
  return new Map([...homes].map(([id, groups]) => [id, groups.map(({ name }) => name)]))
}

/**
 * Ceux d'un seul soliste, d'après ses propres fiches. Le robot des clips relisait tous les membres
 * pour chacune de ses 400 chaînes de solistes : 30 Mo par passage, sur les 5 Go que la base offre
 * par mois (2027-01-02).
 */
export async function homesOf(
  supabase: ServiceClient,
  soloId: string,
  memberIds: readonly string[],
): Promise<string[]> {
  if (memberIds.length === 0) return []
  const { data } = await supabase
    .from('members')
    .select('groups!inner(name)')
    .in('canonical_id', memberIds)
    .neq('group_id', soloId)
    .order('id')
    .throwOnError()
  return data.map(({ groups }) => groups.name)
}
