/**
 * Les jours sans émission (결방), table `show_preemptions`. Le diffuseur fait foi : la grille de
 * MBC (`broadcast-grid.ts`), les avis de SBS. Les autres ne publient rien qu'un robot ait le droit
 * de lire ; Wikipedia et la page du fan qui relaie les programmes préviennent à leur place,
 * parfois des semaines à l'avance. Elles peuvent se tromper, et cèdent devant un programme.
 */
import { kstDayBounds, kstDayKey } from '@/lib/events/date'
import type { ServiceClient } from '@/lib/supabase/service'
import { fetchViaJina } from './jina-fetch'
import { fetchNotices } from './sources/live-show-updates'
import { parseBoardPreemptions } from './sources/sbs-board'
import { BOARD_URL as INKIGAYO_BOARD_URL } from './sources/sbs-inkigayo'
import { SHOW_DESCRIPTORS, type Break, type ParsedLineup } from './types'

const isHearsay = (sourceUrl: string | null) => /wikipedia\.org|carrd\.co/.test(sourceUrl ?? '')

/**
 * Écarte les lineups datés d'un jour SANS épisode. Une page de diffuseur garde
 * son dernier lineup pendant une pause ; celles qui ne le datent pas (Mnet) le
 * voient reporté sur le prochain créneau — donc sur un épisode inexistant.
 */
export function dropPreempted(
  lineups: readonly ParsedLineup[],
  preempted: readonly { show_title: string; kst_day: string; source_url: string | null }[],
): ParsedLineup[] {
  return lineups.filter((l) => {
    const title = SHOW_DESCRIPTORS.find((s) => s.id === l.show)?.displayName
    const day = kstDayKey(l.startAtIso)
    const pause = preempted.find((p) => p.show_title === title && p.kst_day === day)
    return !pause || (isHearsay(pause.source_url) && !l.undated)
  })
}

/** Note les pauses à venir, sauf les jours où un épisode est déjà connu. */
export async function recordBreaks(
  supabase: ServiceClient,
  breaks: readonly Break[],
  today: string,
): Promise<number> {
  const { data: episodes } = await supabase
    .from('show_episodes')
    .select('show_title, kst_day')
    .gte('kst_day', today)
  const known = new Set((episodes ?? []).map((e) => `${e.show_title}|${e.kst_day}`))
  const rows = breaks.flatMap(({ showTitle, kstDay, sourceUrl }) => {
    const show = SHOW_DESCRIPTORS.find((s) => s.displayName === showTitle)
    // « Inkigayo : Dec 11th », un vendredi : une faute de frappe, pas un dimanche sans émission.
    const isAirDay = show?.weekly && new Date(kstDay).getUTCDay() === show.slot.weekday
    return isAirDay && kstDay >= today && !known.has(`${showTitle}|${kstDay}`)
      ? [{ show_title: showTitle, kst_day: kstDay, source_url: sourceUrl }]
      : []
  })
  if (rows.length === 0) return 0
  const { error } = await supabase
    .from('show_preemptions')
    .upsert(rows, { onConflict: 'show_title,kst_day', ignoreDuplicates: true })
  if (error) throw new Error(error.message)
  return rows.length
}

/** Le diffuseur annule : l'émission quitte le calendrier, et le programme annoncé avec elle. */
export async function cancelEpisode(
  supabase: ServiceClient,
  { showTitle, kstDay, sourceUrl }: Break,
): Promise<void> {
  const { error } = await supabase
    .from('show_preemptions')
    .upsert([{ show_title: showTitle, kst_day: kstDay, source_url: sourceUrl }], {
      onConflict: 'show_title,kst_day',
      ignoreDuplicates: true,
    })
  if (error) throw new Error(error.message)

  const { from, to } = kstDayBounds(`${kstDay}T12:00:00+09:00`)
  const { data: announced } = await supabase
    .from('events')
    .select('id')
    .eq('type', 'music_show')
    .eq('title', showTitle)
    .eq('lineup_state', 'announced')
    .gte('start_at', from)
    .lt('start_at', to)
  const ids = (announced ?? []).map((e) => e.id)
  if (ids.length > 0) {
    await supabase.from('event_notifications').delete().in('event_id', ids)
    await supabase.from('events').delete().in('id', ids)
  }
  await supabase
    .from('show_episodes')
    .delete()
    .eq('show_title', showTitle)
    .eq('kst_day', kstDay)
    .is('winner_name', null)
}

/** Lit les avis de pause. Chaque source échoue seule. */
export async function syncBreaks(
  supabase: ServiceClient,
  now = new Date(),
): Promise<{ recorded: number; errors: string[] }> {
  const today = kstDayKey(now.toISOString())
  const errors: string[] = []
  let recorded = 0
  try {
    for (const { kstDay, postUrl } of parseBoardPreemptions(
      await fetchViaJina(INKIGAYO_BOARD_URL),
    )) {
      if (kstDay < today) continue
      await cancelEpisode(supabase, { showTitle: 'Inkigayo', kstDay, sourceUrl: postUrl })
      recorded++
    }
  } catch (e) {
    errors.push(`SBS : ${String(e)}`)
  }
  try {
    recorded += await recordBreaks(supabase, await fetchNotices(now), today)
  } catch (e) {
    errors.push(`carrd : ${String(e)}`)
  }
  return { recorded, errors }
}
