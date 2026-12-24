import { adminDate, adminNumber } from '@/lib/admin/format'
import type { DebutCandidatePayload } from '@/lib/scrapers/debuts/ingest'
import { SHOW_ID_BY_TITLE } from '@/lib/scrapers/music-shows/types'
import { createServiceClient } from '@/lib/supabase/service'

/** Une ligne des files « à ajouter ou à écarter » de l'administration. */
export interface QueueRow {
  id: string
  name: string
  /** Ce qui aide à décider : « 6 membres · NYH Entertainment ». */
  facts: string
  link?: string
}

const SHOW_TITLES = new Map(Object.entries(SHOW_ID_BY_TITLE).map(([title, id]) => [id, title]))

/** « [https://rbn.com RBN Music] (2026–present) » → « RBN Music ». */
const plainLabel = (label: string) =>
  label
    .replace(/\[https?:\S+ ([^\]]+)\]/g, '$1')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim()

const people = (n: number) => `${n} membre${n > 1 ? 's' : ''}`

/** Les groupes repérés sur Fandom, trop peu connus pour entrer tout seuls. */
export async function getDebutQueue(): Promise<QueueRow[]> {
  const { data } = await createServiceClient()
    .from('debut_candidates')
    .select('id, page_title, payload')
    .eq('status', 'pending')
    .order('detected_at', { ascending: false })
    .limit(200)
  return (data ?? []).map((row) => {
    // Une fiche écartée par le robot ne porte qu'une raison, sans nom ni membres.
    const payload = (row.payload ?? {}) as unknown as Partial<DebutCandidatePayload>
    return {
      id: row.id,
      name: payload.name ?? row.page_title,
      facts: [
        payload.debutDate && `débuts le ${adminDate(payload.debutDate)}`,
        payload.members?.length && people(payload.members.length),
        payload.label && plainLabel(payload.label),
        payload.ytVerified && `${adminNumber(payload.ytVerified.subs)} abonnés YouTube`,
      ]
        .filter(Boolean)
        .join(' · '),
      link: payload.fandomUrl,
    }
  })
}

/** Les artistes lus dans les programmes d'émissions et absents du site, les plus vus d'abord. */
export async function getLineupQueue(): Promise<QueueRow[]> {
  const { data } = await createServiceClient()
    .from('lineup_unmatched')
    .select('name_norm, display_name, shows, last_seen')
    .eq('status', 'pending')
    .order('occurrences', { ascending: false })
    .order('last_seen', { ascending: false })
    .limit(200)
  return (data ?? []).map((row) => ({
    id: row.name_norm,
    name: row.display_name,
    facts: `${row.shows.map((id) => SHOW_TITLES.get(id) ?? id).join(', ')} · vu le ${adminDate(row.last_seen)}`,
  }))
}
