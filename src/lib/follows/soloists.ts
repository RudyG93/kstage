import { cache } from 'react'
import { sharedCache } from '@/lib/cache'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { createPublicClient } from '@/lib/supabase/public'
import { getFollowedGroupIds } from './queries'

/** Un membre actuel d'un groupe, et la page qu'il a pour lui seul. */
export interface SoloistOf {
  groupId: string
  groupSlug: string
  soloId: string
}

type PublicClient = ReturnType<typeof createPublicClient>

/** Un ancien membre n'en est pas : ce qu'il sort n'est plus l'affaire du groupe. */
export async function loadSoloists(supabase: PublicClient): Promise<SoloistOf[]> {
  const members = await fetchAllRows((from, to) =>
    supabase
      .from('members')
      .select(
        'group_id, groups!inner(slug), canonical:canonical_id(group_id, groups!inner(is_solo))',
      )
      .eq('status', 'active')
      .not('canonical_id', 'is', null)
      .order('id')
      .range(from, to),
  )
  return members.flatMap(({ group_id, groups, canonical }) =>
    canonical?.groups.is_solo && canonical.group_id !== group_id
      ? [{ groupId: group_id, groupSlug: groups.slug, soloId: canonical.group_id }]
      : [],
  )
}

export const getSoloists = sharedCache(() => loadSoloists(createPublicClient()), ['soloists-of'], {
  revalidate: 3600,
  tags: ['groups', 'members'],
})

/**
 * Suivre un groupe, c'est aussi suivre ses membres. Quand Lee Know a eu sa page, qui suivait
 * Stray Kids a cessé de voir ses sorties : ni calendrier, ni rappel (2027-01-01). Pour les
 * dates et les clips ; les cœurs, eux, ne disent que ce que le visiteur a choisi.
 */
export function withSoloists(
  groupIds: Iterable<string>,
  soloists: readonly SoloistOf[],
): Set<string> {
  const followed = new Set(groupIds)
  const theirs = soloists.filter(({ groupId }) => followed.has(groupId))
  return new Set([...followed, ...theirs.map(({ soloId }) => soloId)])
}

/** L'inverse : ce qui arrive à un soliste arrive aussi à son groupe. */
export function withTheirGroups(
  ids: Iterable<string>,
  soloists: readonly SoloistOf[],
): Set<string> {
  const concerned = new Set(ids)
  const homes = soloists.filter(({ soloId }) => concerned.has(soloId))
  return new Set([...concerned, ...homes.map(({ groupId }) => groupId)])
}

/** Les mêmes abonnements, solistes compris : c'est à eux que partent les rappels. */
export function followsWithSoloists(
  follows: readonly { user_id: string; group_id: string }[],
  soloists: readonly SoloistOf[],
): { userId: string; groupId: string }[] {
  return follows.flatMap(({ user_id, group_id }) =>
    [...withSoloists([group_id], soloists)].map((groupId) => ({ userId: user_id, groupId })),
  )
}

/** Tout ce que suit le visiteur, solistes de ses groupes compris. */
export const getFollowedReach = cache(async (): Promise<Set<string>> => {
  const [followed, soloists] = await Promise.all([getFollowedGroupIds(), getSoloists()])
  return withSoloists(followed, soloists)
})
