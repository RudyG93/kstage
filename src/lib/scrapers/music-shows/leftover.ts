import type { ServiceClient } from '@/lib/supabase/service'

/**
 * La page de M Countdown n'a pas de date. Du vendredi au mercredi, elle montre
 * encore le programme de l'épisode PASSÉ, que l'on reportait sur le suivant : le
 * 17 septembre 2026 a ainsi hérité des 17 artistes du 10.
 */
export function isLeftoverLineup(
  current: readonly string[],
  previous: ReadonlySet<string>,
): boolean {
  if (current.length < 3) return false
  const repeated = current.filter((id) => previous.has(id)).length
  // Deux vrais programmes de suite partagent au plus un tiers de leurs artistes.
  return repeated / current.length >= 0.8
}

/** Groupes de l'épisode précédent de la même émission. */
export async function previousLineup(
  supabase: ServiceClient,
  showTitle: string,
  beforeIso: string,
): Promise<Set<string>> {
  const { data } = await supabase
    .from('events')
    .select('group_id, start_at')
    .eq('type', 'music_show')
    .eq('title', showTitle)
    .lt('start_at', beforeIso)
    .order('start_at', { ascending: false })
    .limit(60)
  const last = data?.[0]?.start_at
  return new Set((data ?? []).filter((e) => e.start_at === last).map((e) => e.group_id))
}
