import { isMainOrNonMv } from '@/lib/events/queries'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'

export type HealthCheck = {
  id: string
  label: string
  severity: 'info' | 'warn'
  count: number
  // Lignes d'exemple prêtes à afficher (bornées — jamais la liste complète).
  sample: string[]
}

export type DataHealthReport = {
  generatedAt: string
  checks: HealthCheck[]
}

/** Nombre maximal de lignes d'exemple par check. */
export const SAMPLE_MAX = 15

// Clips ET sorties : le comptage « catalogue maigre » ne regarde que les clips, mais la dernière
// sortie, qui décide du statut d'activité, compte les deux.
const fetchAllMvEvents = (supabase: ServiceClient) =>
  fetchAllRows((from, to) =>
    supabase
      .from('events')
      .select('group_id, start_at, type')
      .in('type', ['mv', 'release'])
      .or(isMainOrNonMv)
      .eq('hidden', false)
      .order('id')
      .range(from, to),
  )

const fetchAllMembers = (supabase: ServiceClient) =>
  fetchAllRows((from, to) =>
    supabase
      .from('members')
      .select(
        'id, slug, stage_name, real_name, birthday, canonical_id, group_id, photo_url, status, on_hiatus, groups!inner(name)',
      )
      .order('id')
      .range(from, to),
  )

/** Jeux de données partagés par plusieurs checks, chargés une seule fois. */
export async function loadHealthContext(supabase: ServiceClient) {
  const now = new Date()
  const nowIso = now.toISOString()
  const [groups, members, mvRows] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('groups')
        .select(
          'id, name, name_aliases, slug, artist_slug, is_solo, created_at, debut_date, disbanded_on, on_hiatus, image_url, image_landscape, banner_yt_url, part_of, links, agency',
        )
        .order('id')
        .range(from, to),
    ),
    fetchAllMembers(supabase),
    fetchAllMvEvents(supabase),
  ])
  return {
    supabase,
    now,
    nowIso,
    today: nowIso.slice(0, 10),
    groups,
    groupById: new Map(groups.map((g) => [g.id, g])),
    members,
    mvRows,
  }
}

export type HealthContext = Awaited<ReturnType<typeof loadHealthContext>>
