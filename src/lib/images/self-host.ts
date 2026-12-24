import { MAX_SOURCE_BYTES, optimizeImageBuffer } from '@/lib/images/optimize'
import { uploadWebpVerified } from '@/lib/images/upload'
import { createServiceClient } from '@/lib/supabase/service'

// On se présente : Fandom refuse les faux navigateurs depuis septembre 2026.
const UA = 'KStageBot/0.1 (+https://kstage.vercel.app)'
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif'])

/**
 * Télécharge une image distante et la self-host dans un bucket Supabase Storage
 * (même logique que le pipeline refresh-images : valide content-type + taille,
 * upsert, cache-buster `?v=`). Depuis le round 2026-07-18 la source est
 * NORMALISÉE (≤ maxSide px, webp q80) — jamais l'original brut : 814 objets
 * surdimensionnés (max 17 Mo) cassaient l'affichage via Cloudinary fetch.
 * Service-role. Renvoie l'URL publique ou `{error}`.
 */
export async function selfHostImage(
  sourceUrl: string,
  bucket: string,
  idBase: string,
  opts: { maxSide?: number } = {},
): Promise<{ url: string } | { error: string }> {
  let res: Response
  try {
    res = await fetch(sourceUrl, { headers: { 'User-Agent': UA } })
  } catch {
    return { error: 'Cette adresse ne répond pas.' }
  }
  if (!res.ok) return { error: `Le site refuse de donner l’image (${res.status}).` }
  const type = res.headers.get('content-type')?.split(';')[0].trim() ?? ''
  if (!IMAGE_TYPES.has(type))
    return { error: `Ce n’est pas une image (${type || 'type inconnu'}).` }
  const declaredLength = Number(res.headers.get('content-length') ?? 0)
  if (declaredLength > MAX_SOURCE_BYTES) return { error: 'Image trop lourde (plus de 10 Mo).' }
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.byteLength < 1024) return { error: 'Image trop petite ou illisible.' }

  return host(buf, bucket, idBase, opts)
}

/** Une image envoyée depuis l'administration, déjà recadrée par le navigateur. */
export async function hostUpload(
  file: FormDataEntryValue | null,
  bucket: string,
  idBase: string,
): Promise<{ url: string } | { error: string }> {
  if (!(file instanceof File) || file.size === 0) return { error: 'Il manque l’image.' }
  if (file.size > MAX_SOURCE_BYTES) return { error: 'Image trop lourde (plus de 10 Mo).' }
  return host(Buffer.from(await file.arrayBuffer()), bucket, idBase)
}

/** Relue, réduite, réencodée : un fichier qui n'est pas une image s'arrête ici. */
async function host(
  buf: Buffer,
  bucket: string,
  idBase: string,
  opts: { maxSide?: number } = {},
): Promise<{ url: string } | { error: string }> {
  let optimized: Buffer
  try {
    optimized = await optimizeImageBuffer(buf, opts)
  } catch (e) {
    return { error: `Image illisible (${String(e)}).` }
  }

  const admin = createServiceClient()
  const path = `${idBase}.webp`
  const up = await uploadWebpVerified(admin, bucket, path, optimized)
  if (!up.ok) return { error: up.error }
  const { data: pub } = admin.storage.from(bucket).getPublicUrl(path)
  return { url: `${pub.publicUrl}?v=${Date.now()}` }
}
