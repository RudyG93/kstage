import { extractYouTubeId } from '@/lib/events/youtube-id'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'
import { fetchLivingVideos } from './youtube'

/**
 * Les clips retirés de YouTube : leur page n'affichait qu'un cadre gris (« DEUS »
 * de N-ID, 2026-12-24). Tout le catalogue se relit chaque jour, 50 vidéos par
 * requête : environ 90 unités sur 10 000.
 */

interface ClipRow {
  id: string
  title: string
  source_url: string | null
  video_gone_at: string | null
  groups: { name: string } | null
}

export interface ClipChanges {
  gone: ClipRow[]
  back: ClipRow[]
}

/** Au-delà, c'est YouTube qui répond mal, pas les labels qui suppriment. */
const MAX_SHARE_GONE = 0.03

/** Pur : qui a disparu, qui est revenu. Lève si la réponse n'est pas crédible. */
export function clipChanges(rows: readonly ClipRow[], living: ReadonlySet<string>): ClipChanges {
  const watched = rows.flatMap((row) => {
    const video = extractYouTubeId(row.source_url)
    return video ? [{ row, alive: living.has(video) }] : []
  })
  const gone = watched.filter(({ row, alive }) => !alive && !row.video_gone_at)
  if (gone.length > Math.max(5, watched.length * MAX_SHARE_GONE))
    throw new Error(`${gone.length} clips introuvables d’un coup : réponse de YouTube ignorée`)
  return {
    gone: gone.map(({ row }) => row),
    back: watched.filter(({ row, alive }) => alive && row.video_gone_at).map(({ row }) => row),
  }
}

/** Masque les clips supprimés, remontre ceux qui reviennent. */
export async function syncDeadClips(
  supabase: ServiceClient,
  apiKey: string,
): Promise<{ checked: number; gone: string[]; back: string[]; units: number }> {
  const rows = await fetchAllRows<ClipRow>((from, to) =>
    supabase
      .from('events')
      .select('id, title, source_url, video_gone_at, groups(name)')
      .eq('type', 'mv')
      .or('hidden.eq.false,video_gone_at.not.is.null')
      .order('id')
      .range(from, to),
  )
  const videos = rows.flatMap((row) => extractYouTubeId(row.source_url) ?? [])
  const { living, units } = await fetchLivingVideos([...new Set(videos)], apiKey)
  const { gone, back } = clipChanges(rows, living)

  const mark = async (clips: readonly ClipRow[], patch: { hidden: boolean; at: string | null }) => {
    if (clips.length === 0) return
    const { error } = await supabase
      .from('events')
      .update({ hidden: patch.hidden, video_gone_at: patch.at })
      .in(
        'id',
        clips.map((clip) => clip.id),
      )
    if (error) throw new Error(`clips supprimés : ${error.message}`)
  }
  await mark(gone, { hidden: true, at: new Date().toISOString() })
  await mark(back, { hidden: false, at: null })

  const named = (clip: ClipRow) => `${clip.groups?.name ?? '?'} — ${clip.title.slice(0, 80)}`
  return { checked: videos.length, gone: gone.map(named), back: back.map(named), units }
}

/**
 * Un passage reste, sans sa vidéo : celles d'i-dle à Inkigayo et de PLAVE à M Countdown sont
 * devenues privées (2026-12-30), et leur bouton ouvrait une page vide.
 */
export async function unlinkDeadStages(
  supabase: ServiceClient,
  apiKey: string,
  ask = fetchLivingVideos,
): Promise<{ gone: string[]; units: number }> {
  const stages = await fetchAllRows((from, to) =>
    supabase
      .from('events')
      .select('id, title, start_at, stage_url, groups(name)')
      .eq('type', 'music_show')
      .eq('hidden', false)
      .not('stage_url', 'is', null)
      .order('id')
      .range(from, to),
  )
  const rows = stages.map((stage) => ({
    ...stage,
    title: `${stage.title} ${stage.start_at.slice(0, 10)}`,
    source_url: stage.stage_url,
    video_gone_at: null,
  }))
  const videos = rows.flatMap((row) => extractYouTubeId(row.source_url) ?? [])
  const { living, units } = await ask([...new Set(videos)], apiKey)
  const { gone } = clipChanges(rows, living)
  if (gone.length > 0) {
    const { error } = await supabase
      .from('events')
      .update({ stage_url: null, stage_title: null })
      .in(
        'id',
        gone.map(({ id }) => id),
      )
    if (error) throw new Error(`vidéos de passages supprimées : ${error.message}`)
  }
  return { gone: gone.map(({ title, groups }) => `${groups?.name ?? '?'} — ${title}`), units }
}
