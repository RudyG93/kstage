// Synchronisation des préemptions 결방 (2026-08-19) : le board SBS publie
// des avis officiels de déprogrammation (« [결방 공지] 8월 2일(일), 8월 9일(일)
// SBS 인기가요 » constaté le 08/08). Sans eux, le monitor alertait « J-1 sans
// lineup » sur un épisode inexistant et le calendrier affichait un slot
// fantôme. Appelé best-effort par le cron scrape-music-shows (1 fetch
// Jina/run). Seul le board Inkigayo expose ce format ; les autres shows
// n'ont pas de source de préemption branchée — leurs pauses se saisissent à la
// main dans `show_preemptions`.

import type { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { kstDayKey } from '@/lib/events/date'
import { parseBoardPreemptions } from './sources/sbs-board'
import { BOARD_URL as INKIGAYO_BOARD_URL } from './sources/sbs-inkigayo'
import { SHOW_DESCRIPTORS, type ParsedLineup } from './types'

type SupabaseClient = ReturnType<typeof createClient<Database>>

// show_title = displayName du descriptor (clé des slots ET de show_episodes).
const BOARDS = [{ showTitle: 'Inkigayo', boardUrl: INKIGAYO_BOARD_URL }] as const

/**
 * Écarte les lineups datés d'un jour SANS épisode. Une page de diffuseur garde
 * son dernier lineup pendant une pause ; celles qui ne le datent pas (Mnet) le
 * voient reporté sur le prochain créneau — donc sur un épisode inexistant.
 */
export function dropPreempted(
  lineups: readonly ParsedLineup[],
  preempted: readonly { show_title: string; kst_day: string }[],
): ParsedLineup[] {
  const off = new Set(preempted.map((p) => `${p.show_title}|${p.kst_day}`))
  return lineups.filter((l) => {
    const title = SHOW_DESCRIPTORS.find((s) => s.id === l.show)?.displayName
    return !off.has(`${title}|${kstDayKey(l.startAtIso)}`)
  })
}

export async function syncSbsPreemptions(
  supabase: SupabaseClient,
  todayKstKey: string,
): Promise<{ upserted: number; errors: string[] }> {
  let upserted = 0
  const errors: string[] = []
  for (const board of BOARDS) {
    try {
      const res = await fetch(`https://r.jina.ai/${board.boardUrl}`, {
        headers: { 'user-agent': 'KStageBot/0.1 (+https://kstage.vercel.app)' },
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      // Passé exclu : les slots ne regardent jamais en arrière, et un avis
      // périmé re-parsé ne doit pas réécrire l'histoire.
      const rows = parseBoardPreemptions(await res.text()).filter((p) => p.kstDay >= todayKstKey)
      if (rows.length > 0) {
        const { error } = await supabase.from('show_preemptions').upsert(
          rows.map((p) => ({
            show_title: board.showTitle,
            kst_day: p.kstDay,
            source_url: p.postUrl,
          })),
          { onConflict: 'show_title,kst_day', ignoreDuplicates: true },
        )
        if (error) throw new Error(error.message)
        upserted += rows.length
      }
    } catch (err) {
      errors.push(`${board.showTitle}: ${String(err)}`)
    }
  }
  return { upserted, errors }
}
