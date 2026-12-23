import { createServiceClient } from '@/lib/supabase/service'
/** Toutes les suggestions en attente (service_role) — appelé uniquement depuis la page admin gardée. */
export async function getPendingSuggestions() {
  const admin = createServiceClient()
  const { data, error } = await admin
    .from('event_suggestions')
    .select(
      'id, kind, type, title, start_at, source_url, description, created_at, groups!inner(name)',
    )
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
  if (error) throw error
  return data ?? []
}

/** Suggestions d'artiste en attente (service_role) — page admin. */
export async function getPendingArtistSuggestions() {
  const admin = createServiceClient()
  const { data, error } = await admin
    .from('artist_suggestions')
    .select(
      'id, name, kind, agency, debut_date, fandom_name, color_hex, image_url, members, source_url, created_at',
    )
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
  if (error) throw error
  return data ?? []
}

/** Nombre de suggestions en attente (service_role) — pour le badge admin. */
export async function getPendingSuggestionsCount(): Promise<number> {
  const admin = createServiceClient()
  const { count, error } = await admin
    .from('event_suggestions')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending')
  if (error) throw error
  return count ?? 0
}

export type PendingSuggestion = Awaited<ReturnType<typeof getPendingSuggestions>>[number]
export type PendingArtistSuggestion = Awaited<
  ReturnType<typeof getPendingArtistSuggestions>
>[number]
