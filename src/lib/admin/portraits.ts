import { fetchAllRows } from '@/lib/supabase/paginate'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export interface MissingGroup {
  id: string
  name: string
  followed: boolean
  members: { id: string; name: string }[]
}

/** Les artistes actifs sans portrait, par groupe : ceux que tu suis, puis les plus récents. */
export async function getMissingPortraits(): Promise<MissingGroup[]> {
  const supabase = createServiceClient()
  const [members, { data: follows }] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('members')
        .select('id, stage_name, groups!inner(id, name, debut_date)')
        .is('photo_url', null)
        .eq('status', 'active')
        .order('stage_name')
        .order('id')
        .range(from, to),
    ),
    // Lue avec la session de l'admin : seulement SES groupes suivis.
    (await createClient()).from('user_follows').select('group_id'),
  ])
  const followed = new Set((follows ?? []).map((follow) => follow.group_id))
  const groups = new Map<string, MissingGroup & { debut: string }>()
  for (const { id, stage_name, groups: group } of members) {
    const entry = groups.get(group.id) ?? {
      id: group.id,
      name: group.name,
      followed: followed.has(group.id),
      debut: group.debut_date ?? '',
      members: [],
    }
    entry.members.push({ id, name: stage_name })
    groups.set(group.id, entry)
  }
  return [...groups.values()].sort(
    (a, b) => Number(b.followed) - Number(a.followed) || b.debut.localeCompare(a.debut),
  )
}
