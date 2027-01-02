import { cache } from 'react'
import { sharedCache } from '@/lib/cache'
import { createPublicClient } from '@/lib/supabase/public'
import { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/supabase/paginate'

const GROUP_FIELDS =
  // `artist_slug` : cible réelle d'un soliste — cf. groupHref (0068).
  'id, slug, artist_slug, name, debut_date, disbanded_on, on_hiatus, discreet, part_of, color_hex, image_url'

/**
 * Tous les artistes, groupes et solistes. Les mêmes pour tout le monde : lus sans cookies et
 * gardés une heure, ou jusqu'au passage d'un robot (tag `groups`). La page `/groups` a ses deux
 * listes, `getNonSoloGroupsCached` et `getSoloArtistsCached`.
 */
export const getGroupsCached = sharedCache(
  async () =>
    fetchAllRows((from, to) =>
      createPublicClient()
        .from('groups')
        .select(GROUP_FIELDS)
        .order('name')
        .order('id')
        .range(from, to),
    ),
  ['groups-all'],
  { revalidate: 3600, tags: ['groups'] },
)

/**
 * Les vrais groupes, sans les solistes (rangés comme des groupes à un membre,
 * `groups.is_solo`) ni les sous-unités. Mêmes données pour tout le monde : lues
 * sans cookies et gardées une heure, ou jusqu'au passage d'un robot (tag `groups`).
 */
export const getNonSoloGroupsCached = sharedCache(
  async () =>
    fetchAllRows((from, to) =>
      createPublicClient()
        .from('groups')
        .select(GROUP_FIELDS)
        .eq('is_solo', false)
        .is('part_of', null)
        .order('name')
        .order('id')
        .range(from, to),
    ),
  ['groups-non-solo'],
  { revalidate: 3600, tags: ['groups'] },
)

/**
 * Derniers groupes/solistes ajoutés au roster (« New on KStage », rail
 * /groups). Ordre = date d'INSERTION, pas la date de debut : met en avant la couverture qui grandit. Cached anon
 * (public, tag groups).
 */
export const getNewestGroupsCached = sharedCache(
  async (limit = 6) => {
    const supabase = createPublicClient()
    const { data, error } = await supabase
      .from('groups')
      .select(`${GROUP_FIELDS}, created_at, is_solo`)
      .neq('confidence', 'candidate')
      .eq('discreet', false)
      .order('created_at', { ascending: false })
      .limit(limit)
    if (error) throw error
    return data ?? []
  },
  ['groups-newest'],
  { revalidate: 3600, tags: ['groups'] },
)

/**
 * Les solistes, avec le slug de leur membre : la carte mène droit à
 * `/artists/[slug]`. Seul le membre canonique compte (`canonical_id` vide), pas
 * une ancienne appartenance à un groupe. Même cache que les groupes.
 */
export const getSoloArtistsCached = sharedCache(
  async () => {
    const soloists = await fetchAllRows((from, to) =>
      createPublicClient()
        .from('groups')
        .select(`${GROUP_FIELDS}, members!inner(slug, position, canonical_id)`)
        .eq('is_solo', true)
        .eq('members.position', 'Soloist')
        .is('members.canonical_id', null)
        .order('name')
        .order('id')
        .range(from, to),
    )
    return soloists.map((row) => {
      const membersRaw = (row as { members: unknown }).members
      const member = (Array.isArray(membersRaw) ? membersRaw[0] : membersRaw) as {
        slug: string | null
        position: string | null
        canonical_id: string | null
      } | null
      return { ...row, memberSlug: member?.slug ?? null }
    })
  },
  ['groups-solo-artists'],
  { revalidate: 3600, tags: ['groups'] },
)

/** Ceux-là seulement : la colonne « My groups » en montre dix, et relisait les 849 à chaque page. */
export async function getGroupsByIds(ids: string[]) {
  if (ids.length === 0) return []
  const { data, error } = await createPublicClient()
    .from('groups')
    .select(GROUP_FIELDS)
    .in('id', ids)
  if (error) throw error
  return data
}

// `cache()` (request-scoped) : la page groupe appelle getGroupBySlug à la fois
// dans generateMetadata ET dans le composant → une seule requête par render.
export const getGroupBySlug = cache(async (slug: string) => {
  const supabase = await createClient()
  const { data, error } = await supabase.from('groups').select('*').eq('slug', slug).maybeSingle()
  if (error) throw error
  return data
})

export type GroupSummary = Awaited<ReturnType<typeof getNonSoloGroupsCached>>[number]

/**
 * Compteurs de follows par groupe (RPC SECURITY DEFINER publique), mémoïsés
 * par requête — le RPC brut tournait 2× par render sur home et /groups
 * (page + SidebarLeft). Renvoie une Map group_id→follows.
 */
export const getGroupFollowCounts = cache(async (): Promise<Map<string, number>> => {
  const supabase = await createClient()
  const { data } = await supabase.rpc('group_follow_counts')
  return new Map((data ?? []).map((r) => [r.group_id, r.follows]))
})
