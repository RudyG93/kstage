import type { ServiceClient } from '@/lib/supabase/service'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { isSecondaryVideo } from './is-official-mv'
import { songTitleKey } from './song-key'

/**
 * Une chanson = un clip principal. À l'ingestion, chaque vidéo n'est comparée
 * qu'à celles DÉJÀ en base : un « Performance Video » publié avant le MV restait
 * principal, un remix ou un second montage aussi. Cette passe reprend le groupe
 * entier et ne garde qu'une vignette par chanson.
 */

const DAY_MS = 86_400_000
/** Même clip posté par le groupe PUIS par son label, dans les jours qui suivent. */
const REPOST_WINDOW_DAYS = 3
/** Sans mention de version, un même titre plus d'un an après est une vraie reprise. */
const SAME_RELEASE_DAYS = 400

const PERFORMANCE_RE = /\b(performance|dance|choreography)\b/i
const VARIANT_RE =
  /\b(ver|version|remix|mix|re:works|focus|drama|special|edit|editing|live|making|behind|part|pt|side|b-side|b-roll|selfie|self|vertical|sample|director's|short film|animation|docuseries|on the set)\b|_pt|\d+ver\b|\bbts\s*:|쿠키|モード|\bmv\s*:/i

/** Un vrai clip, par opposition à une scène, une danse ou un « special clip ». */
const REAL_MV_RE = /\bM\/?V\b|\bmusic video\b|\bofficial video\b/i
const NOT_A_REAL_MV_RE = /\b(performance|dance|special|focused|fancam|cam|short|solo)\b/i
/** Entre plusieurs versions, celle que le fan coréen connaît. */
const REFERENCE_VERSION_RE = /\b(korean|kr|full|original|cinema)\b/i

export interface MvRow {
  id: string
  title: string
  startAt: string
  sourceId: string | null
  groupName: string
}

export type MvFix =
  | { id: string; patch: { mv_kind: 'main' | 'performance' | 'other_version' } }
  | { id: string; patch: { hidden: true } }

function bySong(rows: readonly MvRow[], keyOf = songTitleKey): Map<string, MvRow[]> {
  return Map.groupBy(rows, (r) => {
    const key = keyOf(r.title, r.groupName)
    return key ? `${r.groupName}|${key}` : `seul|${r.id}`
  })
}

/**
 * Chansons sorties UNIQUEMENT en « Korean Ver. », « Cinema Ver. »… : toutes leurs
 * vidéos étaient rangées en versions secondaires, donc la chanson n'apparaissait
 * nulle part (NCT 127 « Regular », NCT WISH « WISH », SEVENTEEN « Blue »).
 */
export function promoteOrphanSongs(mains: readonly MvRow[], versions: readonly MvRow[]): MvFix[] {
  const withoutFeat = (title: string, group?: string | null) =>
    songTitleKey(title.replace(/\(\s*feat[^)]*\)/gi, ' '), group)
  const known = bySong(mains, withoutFeat)

  const fixes: MvFix[] = []
  for (const [song, clips] of bySong(versions, withoutFeat)) {
    if (known.has(song)) continue
    const candidates = clips
      .filter(
        ({ title }) =>
          REAL_MV_RE.test(title) && !NOT_A_REAL_MV_RE.test(title) && !isSecondaryVideo(title),
      )
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
    const pick = candidates.find((c) => REFERENCE_VERSION_RE.test(c.title)) ?? candidates[0]
    if (pick) fixes.push({ id: pick.id, patch: { mv_kind: 'main' } })
  }
  return fixes
}

/** « '宣告 (Love Shot)' » : le nom de la chanson en chinois. */
const CHINESE = /['‘“「][^'’”」]*[\u4e00-\u9fff]/
const gap = (a: MvRow, b: MvRow) => (Date.parse(a.startAt) - Date.parse(b.startAt)) / DAY_MS

/** Corrections à apporter aux clips `main` d'UN ou plusieurs groupes. Pur. */
export function reconcileMainMvs(rows: readonly MvRow[]): MvFix[] {
  const songs = bySong(rows.filter((r) => !isSecondaryVideo(r.title)))

  // Même seule vidéo de sa chanson, une performance n'est pas un clip.
  const fixes: MvFix[] = rows
    .filter((r) => isSecondaryVideo(r.title))
    .map((r) => ({ id: r.id, patch: { mv_kind: 'performance' } }))
  for (const clips of songs.values()) {
    if (clips.length < 2) continue
    const sorted = [...clips].sort((a, b) => a.startAt.localeCompare(b.startAt))
    const isVariant = (c: MvRow) => PERFORMANCE_RE.test(c.title) || VARIANT_RE.test(c.title)
    const plain = sorted.filter((c) => !isVariant(c))
    // Sortis le même jour en coréen et en chinois (EXO « Love Shot ») : le coréen.
    const korean = plain.find((c) => !CHINESE.test(c.title) && gap(c, plain[0]) <= 1)
    const main = korean ?? plain[0] ?? sorted[0]

    for (const clip of sorted) {
      if (clip === main) continue
      if (isVariant(clip)) {
        const mv_kind = PERFORMANCE_RE.test(clip.title) ? 'performance' : 'other_version'
        fixes.push({ id: clip.id, patch: { mv_kind } })
        continue
      }
      const days = gap(clip, main)
      if (days <= REPOST_WINDOW_DAYS && clip.sourceId !== main.sourceId) {
        fixes.push({ id: clip.id, patch: { hidden: true } })
      } else if (days <= SAME_RELEASE_DAYS) {
        fixes.push({ id: clip.id, patch: { mv_kind: 'other_version' } })
      }
    }
  }
  return fixes
}

/**
 * Passe quotidienne, après la lecture des chaînes. Renvoie le nombre de corrections. Tous les
 * clips, même anciens : une page de soliste créée hier reçoit d'un coup ceux de 2017.
 */
export async function reconcileMvs(supabase: ServiceClient): Promise<number> {
  const rows = await fetchAllRows<{
    id: string
    title: string
    start_at: string
    source_id: string | null
    mv_kind: string | null
    groups: { name: string }
  }>((from, to) =>
    supabase
      .from('events')
      .select('id, title, start_at, source_id, mv_kind, groups!inner(name)')
      .eq('type', 'mv')
      .in('mv_kind', ['main', 'performance', 'other_version'])
      .eq('hidden', false)
      .order('id')
      .range(from, to),
  )

  const pick = (isMain: boolean): MvRow[] =>
    rows
      .filter((e) => (e.mv_kind === 'main') === isMain)
      .map((e) => ({
        id: e.id,
        title: e.title,
        startAt: e.start_at,
        sourceId: e.source_id,
        groupName: e.groups.name,
      }))
  const mains = pick(true)
  const fixes = [
    ...reconcileMainMvs(mains),
    ...promoteOrphanSongs(
      mains.filter((r) => !isSecondaryVideo(r.title)),
      pick(false),
    ),
  ]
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
