import { createHash } from 'node:crypto'
import type { ServiceClient } from '@/lib/supabase/service'
import { uploadVerified } from '@/lib/images/upload'

/** Privé : seule l'administration peut télécharger (`/admin/robots`). */
export const BACKUP_BUCKET = 'backups'
/** Deux semaines pour s'apercevoir d'une erreur. */
const KEEP = 14

const byNewest = (a: { name: string }, b: { name: string }) => b.name.localeCompare(a.name)

async function listBackups(supabase: ServiceClient): Promise<string[]> {
  const { data, error } = await supabase.storage.from(BACKUP_BUCKET).list('', { limit: 100 })
  if (error) throw new Error(`liste des sauvegardes : ${error.message}`)
  return (data ?? [])
    .filter(({ name }) => /^catalogue-[\d-]+\.json\.gz$/.test(name))
    .sort(byNewest)
    .map(({ name }) => name)
}

/** Range le fichier du jour, relu octet par octet, puis retire les plus anciens. */
export async function keepInSupabase(
  supabase: ServiceClient,
  file: Buffer,
  takenAt: string,
): Promise<{ name: string; kept: number }> {
  const name = `catalogue-${takenAt.slice(0, 10)}.json.gz`
  const sent = await uploadVerified(supabase, BACKUP_BUCKET, name, file, 'application/gzip')
  if (!sent.ok) throw new Error(sent.error)
  const names = await listBackups(supabase)
  const old = names.slice(KEEP)
  if (old.length > 0) await supabase.storage.from(BACKUP_BUCKET).remove(old)
  return { name, kept: names.length - old.length }
}

/** Adresse de téléchargement de la dernière sauvegarde, valable une minute. */
export async function latestBackupUrl(supabase: ServiceClient): Promise<string | null> {
  const [latest] = await listBackups(supabase)
  if (!latest) return null
  const { data } = await supabase.storage
    .from(BACKUP_BUCKET)
    .createSignedUrl(latest, 60, { download: true })
  return data?.signedUrl ?? null
}

/** Cloudinary : les paramètres triés, collés au secret, puis SHA-1. */
export function cloudinarySignature(params: Record<string, string>, secret: string): string {
  const sorted = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&')
  return createHash('sha1')
    .update(sorted + secret)
    .digest('hex')
}

/**
 * Une deuxième copie, hors de Supabase : la première disparaîtrait avec lui.
 * `null` tant que les deux clés ne sont pas dans Vercel. Toujours le même nom :
 * Cloudinary garde la dernière, Supabase garde l'historique.
 */
export async function copyToCloudinary(file: Buffer, now = new Date()): Promise<boolean | null> {
  const cloud = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME
  const key = process.env.CLOUDINARY_API_KEY
  const secret = process.env.CLOUDINARY_API_SECRET
  if (!cloud || !key || !secret) return null

  const params = {
    public_id: 'kstage/catalogue.json.gz',
    timestamp: String(Math.floor(now.getTime() / 1000)),
    // Privé : sans adresse signée, personne ne peut le lire.
    type: 'private',
  }
  const form = new FormData()
  for (const [name, value] of Object.entries(params)) form.set(name, value)
  form.set('api_key', key)
  form.set('signature', cloudinarySignature(params, secret))
  form.set('file', new Blob([new Uint8Array(file)], { type: 'application/gzip' }))
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/raw/upload`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(60_000),
  })
  if (!res.ok) throw new Error(`Cloudinary refuse la copie (${res.status})`)
  return true
}
