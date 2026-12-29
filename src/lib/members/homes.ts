import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'

/**
 * Les groupes de chaque soliste, par leur nom, rangés par `group_id` du soliste. La fiche d'un
 * membre dans son groupe mène à la sienne (`canonical_id`).
 */
export async function loadHomes(supabase: ServiceClient): Promise<Map<string, string[]>> {
  const members = await fetchAllRows((from, to) =>
    supabase
      .from('members')
      .select('id, group_id, canonical_id, groups!inner(name)')
      .order('id')
      .range(from, to),
  )
  const pageOf = new Map(members.map(({ id, group_id }) => [id, group_id]))
  const homes = new Map<string, string[]>()
  for (const { group_id, canonical_id, groups } of members) {
    const soloist = canonical_id && pageOf.get(canonical_id)
    if (!soloist || soloist === group_id) continue
    homes.set(soloist, [...(homes.get(soloist) ?? []), groups.name])
  }
  return homes
}
