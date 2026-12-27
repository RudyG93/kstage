import { cache } from 'react'
import { sharedCache } from '@/lib/cache'
import { createPublicClient } from '@/lib/supabase/public'
import { createClient } from '@/lib/supabase/server'

const GROUP_FIELDS =
  // `artist_slug` : cible réelle d'un soliste — cf. groupHref (0068).
  'id, slug, artist_slug, name, fandom_name, debut_date, disbanded_on, on_hiatus, discreet, part_of, color_hex, image_url'

/**
 * Liste publique des groupes, mise en cache (§2 perf). Data identique pour tous
 * et qui change rarement → on évite de retaper Supabase à chaque requête (la
 * landing rend ~150 groupes). Client anon SANS cookies : `sharedCache`
 * interdit la lecture de cookies. Revalidation horaire ; tag `groups` pour une
 * invalidation ciblée si un jour un ajout de groupe doit être visible immédiatement.
 */
export const getGroupsCached = sharedCache(
  async () => {
    const supabase = createPublicClient()
    const { data, error } = await supabase
      .from('groups')
      .select(GROUP_FIELDS)
      .order('name', { ascending: true })
    if (error) throw error
    return data ?? []
  },
  ['groups-all'],
  { revalidate: 3600, tags: ['groups'] },
)

/**
 * Liste tous les groupes (solos + multi-membres). Utilisé par les surfaces qui
 * mélangent encore les deux (calendar filter, sidebar Home, home page). La page
 * `/groups` utilise désormais `getNonSoloGroupsCached` et `getSoloArtistsCached` (deux onglets).
 */
// `cache()` request-scoped : sidebar Home, calendar filter et home page l'appellent
// dans le même render → une seule requête Supabase par requête HTTP.
export const getGroups = cache(async () => {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('groups')
    .select(GROUP_FIELDS)
    .order('name', { ascending: true })
  if (error) throw error
  return data ?? []
})

/**
 * Les vrais groupes, sans les solistes (rangés comme des groupes à un membre,
 * `groups.is_solo`) ni les sous-unités. Mêmes données pour tout le monde : lues
 * sans cookies et gardées une heure, ou jusqu'au passage d'un robot (tag `groups`).
 */
export const getNonSoloGroupsCached = sharedCache(
  async () => {
    const supabase = createPublicClient()
    const { data, error } = await supabase
      .from('groups')
      .select(GROUP_FIELDS)
      .eq('is_solo', false)
      .is('part_of', null)
      .order('name', { ascending: true })
    if (error) throw error
    return data ?? []
  },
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
    const supabase = createPublicClient()
    const { data, error } = await supabase
      .from('groups')
      .select(`${GROUP_FIELDS}, members!inner(slug, position, canonical_id)`)
      .eq('is_solo', true)
      .eq('members.position', 'Soloist')
      .is('members.canonical_id', null)
      .order('name', { ascending: true })
    if (error) throw error
    return (data ?? []).map((row) => {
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
