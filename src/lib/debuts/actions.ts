'use server'

// Les décisions de Rudy sur les deux files d'artistes à ajouter (`queue.ts`).
// Une ligne par appel : chaque ajout a ainsi son propre temps d'exécution.
// Service role après contrôle isAdmin (les tables sont fermées à tous par RLS).

import { revalidatePath, revalidateTag } from 'next/cache'
import { after } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isAdmin } from '@/lib/auth/admin'
import {
  createFromPayload,
  enrichNewGroupMedia,
  ingestNamedGroups,
  type DebutCandidatePayload,
} from '@/lib/scrapers/debuts/ingest'
import { createServiceClient } from '@/lib/supabase/service'

// Création admin → le nouveau groupe doit apparaître PARTOUT tout de suite :
// purge du data cache public (listes /groups, next-event — Lot 4) + MVs
// récupérés en arrière-plan (after(), la réponse ne l'attend pas).
function afterCreateGroup(groupId: string) {
  revalidateTag('groups', { expire: 0 })
  revalidateTag('events', { expire: 0 })
  const apiKey = process.env.YOUTUBE_API_KEY
  if (!apiKey) return
  after(async () => {
    try {
      const res = await enrichNewGroupMedia(createServiceClient(), groupId, apiKey)
      console.log(`[admin-debuts] enrich ${groupId}:`, JSON.stringify(res))
      revalidateTag('events', { expire: 0 })
      revalidateTag('groups', { expire: 0 })
    } catch (e) {
      console.error(`[admin-debuts] enrich ${groupId} failed: ${String(e)}`)
    }
  })
}

/** `error` : rien n'a changé, la ligne reste. `note` : triée, avec une précision. */
type Decision = { error?: string; note?: string }

/** Pourquoi la fiche n'a pas pu être créée (`ingestNamedGroups`). */
const WHY: Record<string, string> = {
  'search-failed': 'Fandom ne répond pas, réessaie plus tard',
  'no-infobox-match': 'pas de fiche à ce nom sur Fandom',
}

async function requireAdmin(): Promise<boolean> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return !!user && isAdmin(user.email)
}

export async function approveDebutCandidate(id: string): Promise<Decision> {
  if (!(await requireAdmin())) return { error: 'Réservé à l’administration.' }
  const supabase = createServiceClient()
  const { data: row } = await supabase
    .from('debut_candidates')
    .select('id, status, payload')
    .eq('id', id)
    .maybeSingle()
  if (!row || row.status !== 'pending') return { error: 'déjà trié' }
  const payload = row.payload as unknown as DebutCandidatePayload | null
  if (!payload?.name) return { error: 'fiche incomplète, à créer à la main' }

  const res = await createFromPayload(supabase, payload)
  if ('error' in res) return { error: res.error }

  await supabase
    .from('debut_candidates')
    .update({ status: 'created', group_id: res.groupId, decided_at: new Date().toISOString() })
    .eq('id', id)
  afterCreateGroup(res.groupId)
  revalidatePath('/admin')
  return {}
}

export async function dismissDebutCandidate(id: string): Promise<Decision> {
  if (!(await requireAdmin())) return { error: 'Réservé à l’administration.' }
  await createServiceClient()
    .from('debut_candidates')
    .update({ status: 'dismissed', decided_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'pending')
  revalidatePath('/admin')
  return {}
}

export async function createLineupArtist(nameNorm: string): Promise<Decision> {
  if (!(await requireAdmin())) return { error: 'Réservé à l’administration.' }
  const supabase = createServiceClient()
  const { data: row } = await supabase
    .from('lineup_unmatched')
    .select('name_norm, display_name, status')
    .eq('name_norm', nameNorm)
    .maybeSingle()
  if (!row || row.status !== 'pending') return { error: 'déjà trié' }

  const { created, skipped } = await ingestNamedGroups(supabase, [row.display_name], {
    youtubeKey: process.env.YOUTUBE_API_KEY,
  })
  if (created.length === 0) {
    const reason = skipped[0]?.reason ?? 'unknown'
    if (reason === 'already-in-db') {
      // Variante de nom d'un groupe existant : rien à créer, on sort de la file.
      await supabase
        .from('lineup_unmatched')
        .update({ status: 'ignored' })
        .eq('name_norm', nameNorm)
      revalidatePath('/admin')
      return { note: 'déjà sur KStage sous un autre nom.' }
    }
    // Échec fandom (no-infobox-match, search-failed…) : l'entrée RESTE pending
    // pour une création manuelle de repli.
    return { error: WHY[reason] ?? `impossible à créer (${reason})` }
  }
  await supabase.from('lineup_unmatched').update({ status: 'created' }).eq('name_norm', nameNorm)
  const { data: g } = await supabase
    .from('groups')
    .select('id')
    .eq('name', created[0])
    .maybeSingle()
  if (g) afterCreateGroup(g.id)
  revalidatePath('/admin')
  return {}
}

export async function ignoreLineupUnmatched(nameNorm: string): Promise<Decision> {
  if (!(await requireAdmin())) return { error: 'Réservé à l’administration.' }
  await createServiceClient()
    .from('lineup_unmatched')
    .update({ status: 'ignored' })
    .eq('name_norm', nameNorm)
    .eq('status', 'pending')
  revalidatePath('/admin')
  return {}
}
