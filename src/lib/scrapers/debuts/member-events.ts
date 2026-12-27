import type { SupabaseClient } from '@supabase/supabase-js'
import { mentionsArtist } from '@/lib/scrapers/group-match'
import type { Database } from '@/types/database'

/**
 * Un membre obtient sa propre fiche : ses sorties, rangées jusque-là chez son
 * groupe, le suivent.
 */

type Client = SupabaseClient<Database>

/** Un nom trop court matche tout : `ten` vit dans « listen », `roa` dans « broad ». */
export const SHORT_NAME_LENGTH = 4

interface MemberEvent {
  id: string
  title: string
  type: string
  start_at: string
}

/**
 * Les events du groupe dont le TITRE nomme le membre en MOT ENTIER. Jamais une
 * sous-chaîne : une sortie attribuée à la mauvaise personne coûte bien plus cher
 * qu'une sortie manquante (trois clips de SISTAR attribués à IVE, 2026-08-21).
 */
export async function eventsNaming(
  supabase: Client,
  groupId: string,
  name: string,
): Promise<MemberEvent[]> {
  const { data, error } = await supabase
    .from('events')
    .select('id, title, type, start_at')
    .eq('group_id', groupId)
    // Un event masqué reste où il est : le déplacer le ferait changer de fiche
    // sans que personne ne puisse le voir ni le vérifier.
    .eq('hidden', false)
    .order('start_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []).filter((e) => mentionsArtist(e.title, name))
}

/** Ses sorties quittent le groupe pour sa fiche. Rend le message d'erreur, s'il y en a une. */
export async function moveEvents(
  supabase: Client,
  toGroupId: string,
  events: readonly MemberEvent[],
): Promise<string | null> {
  if (events.length === 0) return null
  const { error } = await supabase
    .from('events')
    .update({ group_id: toGroupId, member_id: null })
    .in(
      'id',
      events.map((e) => e.id),
    )
  if (error) return error.message
  // « Clip d'un membre » chez le groupe, clip tout court chez lui : sans ça, sa
  // propre page ne les montre pas (12 clips cachés, dont quatre de Yeonjun).
  await supabase
    .from('events')
    .update({ mv_kind: 'main' })
    .eq('group_id', toGroupId)
    .eq('mv_kind', 'member')
  return null
}
