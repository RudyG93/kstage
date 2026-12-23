import type { ServiceClient } from '@/lib/supabase/service'
import { songTitleKey } from './song-key'

/**
 * Une chanson = un clip principal. À l'ingestion, chaque vidéo n'est comparée
 * qu'à celles DÉJÀ en base, avec un titre identique : un « Performance Video »
 * publié avant le MV restait principal, et le même clip posté par le groupe puis
 * par son label (« 'NOISE' MV », « - NOISE MV ») comptait deux fois.
 */

const DAY_MS = 86_400_000
/** Les déclinaisons d'un clip sortent dans les deux semaines qui l'entourent. */
const VARIANT_WINDOW_DAYS = 14
/** Un même clip est reposté dans les jours qui suivent ; au-delà, c'est un remake. */
const REPOST_WINDOW_DAYS = 3

const PERFORMANCE_RE = /\b(performance|dance|choreography)\b/i
const VARIANT_RE =
  /\b(ver|version|focus|drama|special|edit|editing|live|making|part|pt|b-side|b-roll)\b|_pt|\bbts\s*:|쿠키|モード|\bmv\s*:/i

export interface MainMv {
  id: string
  title: string
  startAt: string
  sourceId: string | null
  groupName: string
}

export type MvFix =
  | { id: string; patch: { mv_kind: 'performance' | 'other_version' } }
  | { id: string; patch: { hidden: true } }

/** Corrections à apporter aux clips `main` d'UN ou plusieurs groupes. Pur. */
export function reconcileMainMvs(rows: readonly MainMv[]): MvFix[] {
  const songs = Map.groupBy(rows, (r) => {
    const key = songTitleKey(r.title, r.groupName)
    return key ? `${r.groupName}|${key}` : `seul|${r.id}`
  })

  const fixes: MvFix[] = []
  for (const clips of songs.values()) {
    if (clips.length < 2) continue
    const sorted = [...clips].sort((a, b) => a.startAt.localeCompare(b.startAt))
    const isVariant = (c: MainMv) => PERFORMANCE_RE.test(c.title) || VARIANT_RE.test(c.title)
    const originals = sorted.filter((c) => !isVariant(c))
    const near = (a: MainMv, b: MainMv, days: number) =>
      Math.abs(Date.parse(a.startAt) - Date.parse(b.startAt)) <= days * DAY_MS

    for (const clip of sorted.filter(isVariant)) {
      if (!originals.some((o) => near(o, clip, VARIANT_WINDOW_DAYS))) continue
      const mv_kind = PERFORMANCE_RE.test(clip.title) ? 'performance' : 'other_version'
      fixes.push({ id: clip.id, patch: { mv_kind } })
    }

    const kept: MainMv[] = []
    for (const clip of originals) {
      const repost = kept.some(
        (k) => k.sourceId !== clip.sourceId && near(k, clip, REPOST_WINDOW_DAYS),
      )
      if (repost) fixes.push({ id: clip.id, patch: { hidden: true } })
      else kept.push(clip)
    }
  }
  return fixes
}

/** Passe quotidienne, après la lecture des chaînes. Renvoie le nombre de corrections. */
export async function reconcileRecentMvs(supabase: ServiceClient, days = 60): Promise<number> {
  const { data, error } = await supabase
    .from('events')
    .select('id, title, start_at, source_id, groups!inner(name)')
    .eq('type', 'mv')
    .eq('mv_kind', 'main')
    .eq('hidden', false)
    .gte('start_at', new Date(Date.now() - days * DAY_MS).toISOString())
    .limit(1000)
  if (error) throw new Error(`reconcile : ${error.message}`)

  const fixes = reconcileMainMvs(
    (data ?? []).map((e) => ({
      id: e.id,
      title: e.title,
      startAt: e.start_at,
      sourceId: e.source_id,
      groupName: e.groups.name,
    })),
  )
  for (const { id, patch } of fixes) {
    const { error: upErr } = await supabase
      .from('events')
      .update(patch)
      .eq('id', id)
      .eq('hidden', false)
    if (upErr) console.error(`reconcile ${id} : ${upErr.message}`)
  }
  return fixes.length
}
