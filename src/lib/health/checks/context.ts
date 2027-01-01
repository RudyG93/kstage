import { isMainOrNonMv } from '@/lib/events/queries'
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

// MV **et** releases : le comptage « catalogue maigre » ne regarde que les mv,
// mais la DERNIÈRE SORTIE (qui décide du statut d'activité) compte les deux.
async function fetchAllMvEvents(supabase: ServiceClient) {
  const rows: { group_id: string | null; start_at: string; type: string }[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from('events')
      .select('group_id, start_at, type')
      .in('type', ['mv', 'release'])
      .or(isMainOrNonMv)
      .eq('hidden', false)
      .range(from, from + 999)
    if (error) throw new Error(`events mv: ${error.message}`)
    rows.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  return rows
}

// members a franchi le cap PostgREST de 1000 rows (1162 au 2026-08-08) : sans
// pagination, les ~160 derniers étaient absents des checks → le croisement
// oversized comptait leurs photos comme orphelines (8 purgées à tort le 07/08).
async function fetchAllMembers(supabase: ServiceClient) {
  const rows: {
    id: string
    slug: string | null
    stage_name: string
    real_name: string | null
    birthday: string | null
    canonical_id: string | null
    group_id: string
    photo_url: string | null
    status: string
    groups: { name: string } | null
  }[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from('members')
      .select(
        'id, slug, stage_name, real_name, birthday, canonical_id, group_id, photo_url, status, groups!inner(name)',
      )
      .range(from, from + 999)
    if (error) throw new Error(`members: ${error.message}`)
    rows.push(...((data ?? []) as unknown as typeof rows))
    if (!data || data.length < 1000) break
  }
  return rows
}

/** Jeux de données partagés par plusieurs checks, chargés une seule fois. */
export async function loadHealthContext(supabase: ServiceClient) {
  const now = new Date()
  const nowIso = now.toISOString()
  // members est PAGINÉ (cap PostgREST de 1000 rows franchi).
  const [{ data }, members, mvRows] = await Promise.all([
    supabase
      .from('groups')
      .select(
        'id, name, name_aliases, slug, artist_slug, is_solo, created_at, debut_date, disbanded_on, image_url, image_landscape, banner_yt_url, part_of, links',
      ),
    fetchAllMembers(supabase),
    fetchAllMvEvents(supabase),
  ])
  const groups = data ?? []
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
