import { displaySongTitle } from '@/lib/events/title'
import { clipSingers, type Singer } from '@/lib/members/clip-singers'
import { loadSubUnits, type SubUnit } from './sub-units'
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
  | { id: string; patch: { singers: string | null } }

function bySong(rows: readonly MvRow[], keyOf = songTitleKey): Map<string, MvRow[]> {
  return Map.groupBy(rows, (r) => {
    const key = keyOf(r.title, r.groupName)
    return key ? `${r.groupName}|${key}` : `seul|${r.id}`
  })
}

const gap = (a: MvRow, b: MvRow) => (Date.parse(a.startAt) - Date.parse(b.startAt)) / DAY_MS
const letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')

/**
 * « 베스티(BESTie) - 두근두근 » et « [MV] BESTie _ Pitapat(두근두근) » : une chanson, postée par
 * l'artiste et par son distributeur, l'un sans la traduction. On garde celle qui la donne.
 */
function translatedTwins(
  rows: readonly MvRow[],
  among: readonly MvRow[] = rows,
): Map<string, MvRow> {
  const byGroup = Map.groupBy(among, (r) => r.groupName)
  const twins = new Map<string, MvRow>()
  for (const row of rows) {
    const name = letters(displaySongTitle(row.title, row.groupName))
    if (!/^[가-힣]{2,}$/.test(name)) continue
    const twin = byGroup
      .get(row.groupName)
      ?.find(
        (other) =>
          Math.abs(gap(other, row)) <= REPOST_WINDOW_DAYS &&
          letters(other.title).includes(name) &&
          /^[a-z0-9]+$/.test(letters(displaySongTitle(other.title, other.groupName))),
      )
    if (twin) twins.set(row.id, twin)
  }
  return twins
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
  // « 두근두근 » est déjà là sous « Pitapat(두근두근) » : promu ici, écarté le lendemain, sans fin.
  const twins = translatedTwins(versions, mains)

  const fixes: MvFix[] = []
  for (const [song, clips] of bySong(versions, withoutFeat)) {
    if (known.has(song)) continue
    const candidates = clips
      .filter(
        ({ id, title }) =>
          !twins.has(id) &&
          REAL_MV_RE.test(title) &&
          !NOT_A_REAL_MV_RE.test(title) &&
          !isSecondaryVideo(title),
      )
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
    const pick = candidates.find((c) => REFERENCE_VERSION_RE.test(c.title)) ?? candidates[0]
    if (pick) fixes.push({ id: pick.id, patch: { mv_kind: 'main' } })
  }
  return fixes
}

/** « '宣告 (Love Shot)' » : le nom de la chanson en chinois. */
const CHINESE = /['‘“「][^'’”」]*[\u4e00-\u9fff]/

/** Corrections à apporter aux clips `main` d'UN ou plusieurs groupes. Pur. */
export function reconcileMainMvs(rows: readonly MvRow[]): MvFix[] {
  const clipsOnly = rows.filter((r) => !isSecondaryVideo(r.title))
  const twins = translatedTwins(clipsOnly)
  const songs = bySong(clipsOnly.filter((r) => !twins.has(r.id)))

  // Même seule vidéo de sa chanson, une performance n'est pas un clip.
  const fixes: MvFix[] = rows
    .filter((r) => isSecondaryVideo(r.title))
    .map((r) => ({ id: r.id, patch: { mv_kind: 'performance' } }))
  for (const [id, twin] of twins) {
    const clip = clipsOnly.find((r) => r.id === id)
    if (clip?.sourceId === twin.sourceId) fixes.push({ id, patch: { mv_kind: 'other_version' } })
    else fixes.push({ id, patch: { hidden: true } })
  }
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

/** « Love Riot » est à Giselle, pas à aespa : qui signe chaque clip, quand ce n'est plus à jour. */
function signClips(
  clips: readonly { id: string; title: string; group_id: string; singers: string | null }[],
  members: readonly (Singer & { group_id: string })[],
  units: readonly SubUnit[],
): MvFix[] {
  const byGroup = Map.groupBy(members, ({ group_id }) => group_id)
  const unitsOf = Map.groupBy(units, ({ main }) => main)
  return clips.flatMap(({ id, title, group_id, singers: before }) => {
    const singers = clipSingers(
      title,
      byGroup.get(group_id) ?? [],
      (unitsOf.get(group_id) ?? []).map(({ name, name_aliases }) => ({
        stage_name: name,
        other_names: name_aliases,
      })),
    )
    return singers === before ? [] : [{ id, patch: { singers } }]
  })
}

/**
 * Passe quotidienne, après la lecture des chaînes. Renvoie le nombre de corrections. Tous les
 * clips, même anciens : une page de soliste créée hier reçoit d'un coup ceux de 2017.
 */
export async function reconcileMvs(supabase: ServiceClient): Promise<number> {
  const rows = await fetchAllRows<{
    id: string
    group_id: string
    title: string
    singers: string | null
    start_at: string
    source_id: string | null
    mv_kind: string | null
    groups: { name: string }
  }>((from, to) =>
    supabase
      .from('events')
      .select('id, group_id, title, singers, start_at, source_id, mv_kind, groups!inner(name)')
      .eq('type', 'mv')
      .in('mv_kind', ['main', 'performance', 'other_version'])
      .eq('hidden', false)
      .order('id')
      .range(from, to),
  )
  const members = await fetchAllRows<Singer & { group_id: string }>((from, to) =>
    supabase
      .from('members')
      .select('group_id, stage_name, other_names')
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
    ...signClips(rows, members, await loadSubUnits(supabase)),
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
