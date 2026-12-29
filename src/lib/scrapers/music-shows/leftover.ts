import type { ServiceClient } from '@/lib/supabase/service'

/**
 * Un programme déjà vu, reporté sur l'épisode suivant.
 *
 * La page de M Countdown n'a pas de date. Du vendredi au mercredi, elle montre
 * encore le programme de l'épisode PASSÉ : le 17 septembre 2026 a ainsi hérité des
 * 17 artistes du 10. Pour elle, quatre artistes sur cinq suffisent.
 *
 * Une source datée peut se tromper aussi. Là, il faut le programme entier : deux vrais
 * épisodes de suite ont partagé jusqu'à douze artistes sur quatorze, jamais tous.
 */
export function isLeftoverLineup(
  current: readonly string[],
  previous: ReadonlySet<string>,
  undated = false,
): boolean {
  if (current.length < 3) return false
  const share = current.filter((id) => previous.has(id)).length / current.length
  if (undated) return share >= 0.8
  return share === 1 && current.length >= 5 && new Set(current).size === previous.size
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
