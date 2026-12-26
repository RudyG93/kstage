'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/auth/require-admin'
import { createServiceClient } from '@/lib/supabase/service'

/** Corrige le titre d'un event (admin only). `title` est NOT NULL — refus si vide. */
export async function updateEventTitle(
  eventId: string,
  title: string,
): Promise<{ error: string } | { ok: true }> {
  const gate = await requireAdmin()
  if ('error' in gate) return gate

  const clean = title.trim()
  if (!clean) return { error: 'Il faut un titre.' }

  const { error } = await createServiceClient()
    .from('events')
    .update({ title: clean })
    .eq('id', eventId)
  if (error) return { error: 'Le titre n’a pas pu être enregistré.' }

  revalidatePath('/', 'layout')
  revalidatePath('/admin/content')
  return { ok: true }
}

/** La page des billets, la même pour toutes les dates d'une tournée (admin only). */
export async function setTicketUrl(
  eventIds: string[],
  url: string,
): Promise<{ error: string } | { ok: true }> {
  const gate = await requireAdmin()
  if ('error' in gate) return gate

  const clean = url.trim()
  if (!URL.canParse(clean) || new URL(clean).protocol !== 'https:')
    return { error: 'Colle l’adresse complète, https:// compris.' }

  const { error } = await createServiceClient()
    .from('events')
    .update({ ticket_url: clean })
    .in('id', eventIds)
    .eq('type', 'concert')
  if (error) return { error: 'Le lien n’a pas pu être enregistré.' }

  revalidatePath('/', 'layout')
  revalidatePath('/admin/content')
  return { ok: true }
}

/**
 * Masque/ré-affiche un event (admin only) — un faux event mis-scrapé sans le
 * supprimer. `hidden` est filtré dans les requêtes display/search (queries.ts).
 */
export async function setEventHidden(
  eventId: string,
  hidden: boolean,
): Promise<{ error: string } | { ok: true }> {
  const gate = await requireAdmin()
  if ('error' in gate) return gate

  const { error } = await createServiceClient().from('events').update({ hidden }).eq('id', eventId)
  if (error) return { error: 'Le changement n’a pas pu être enregistré.' }

  revalidatePath('/', 'layout')
  revalidatePath('/admin/content')
  return { ok: true }
}
