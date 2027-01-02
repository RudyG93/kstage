const CLOUD = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME

/**
 * Cloudinary `fetch` va CHERCHER l'image sur le réseau : il ne peut rien faire
 * d'une `blob:` (mémoire du navigateur) ni d'une `data:`. L'aperçu optimiste
 * qui suit un recadrage d'avatar est justement une `blob:` — proxyée, elle
 * partait en `…/fetch/blob%3A…` et Cloudinary répondait 400, donc image
 * cassée jusqu'au rechargement de la page. Local = servi tel quel.
 */
const isRemote = (url: string): boolean => /^https?:\/\//i.test(url)

/**
 * L'URL est-elle servie par NOTRE bucket public Supabase ?
 *
 * Ancré sur l'origine, jamais sur une sous-chaîne : `avatar_url` est écrit par
 * l'utilisateur (la policy `profiles: update own` ne contrôle pas les
 * colonnes), et un `https://attaquant.example/storage/v1/object/...` passait le
 * test « l'URL contient /storage/v1/object/ ». Servie brute, elle faisait
 * récolter l'IP de chaque lecteur par l'attaquant. La base le refuse depuis la
 * migration 0072 ; ceci est la seconde barrière, et elle couvre aussi les
 * lignes écrites avant.
 */
export function isOwnStorageUrl(url: string): boolean {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!base) return false
  try {
    return new URL(url).origin === new URL(base).origin
  } catch {
    return false
  }
}

/** Une vignette de clip porte souvent ses bandes noires : dans un carré, elles mangent un tiers. */
const isClip = (url: string) => new URL(url).hostname === 'i.ytimg.com'

/**
 * Redimensionne une image distante via Cloudinary fetch, centrée sur le sujet. `f_auto,q_auto` =
 * format et qualité optimisés. Sans cloud name configuré, on renvoie l'URL d'origine.
 */
export function faceCrop(url: string, width: number, height: number): string {
  if (!CLOUD || !isRemote(url)) return url
  const t = `${isClip(url) ? 'e_trim:10/' : ''}c_fill,g_auto,w_${width},h_${height},f_auto,q_auto`
  return `https://res.cloudinary.com/${CLOUD}/image/fetch/${t}/${encodeURIComponent(url)}`
}

/**
 * La petite vignette d'un artiste, partout la même. Chaque taille compte comme une image de plus
 * dans la limite gratuite de Cloudinary, et le site en demandait huit, de 40 à 96 pixels.
 */
export const thumbnail = (url: string): string => faceCrop(url, 80, 80)

/** Même cadrage, en JPEG : l'image de partage ne lit ni le WebP ni l'AVIF que `f_auto` choisirait. */
export const shareCrop = (url: string, width: number, height: number): string =>
  faceCrop(url, width, height).replace('f_auto', 'f_jpg')

/** Au-delà de trois visages, une photo de groupe reste une photo de groupe. */
const MOST_FACES = 3

/**
 * Combien de visages sur cette image, jusqu'à trois ; `null` si on ne sait pas. Cloudinary les
 * compte sans clé ni module payant, mais ne sait répondre que par une image : on lui demande un
 * pixel de large par visage, plus un.
 */
export async function countFaces(url: string): Promise<number | null> {
  if (!CLOUD || !isRemote(url)) return null
  const width = (faces: number): string =>
    faces === 0
      ? 'c_scale,w_1'
      : `if_fc_gte_${faces}/c_scale,w_${faces + 1}/if_else/${width(faces - 1)}/if_end`
  const res = await fetch(
    `https://res.cloudinary.com/${CLOUD}/image/fetch/${width(MOST_FACES)}/f_png/${encodeURIComponent(url)}`,
    { signal: AbortSignal.timeout(20_000) },
  ).catch(() => null)
  if (!res?.ok) return null
  // Largeur d'un PNG : quatre octets, juste après sa signature et le nom du premier bloc.
  const head = Buffer.from(await res.arrayBuffer())
  return head.length < 20 ? null : head.readUInt32BE(16) - 1
}

/**
 * Que reste-t-il d'une image sans ses bords unis ? YouTube demande un bandeau en 16:9, et beaucoup
 * d'artistes n'en remplissent que le milieu : BIGBANG flottait entre deux bandes noires. D'autres
 * en laissent un tout blanc, comme Kim Ji Woong.
 */
export async function shapeOf(url: string): Promise<'blank' | 'strip' | 'full'> {
  if (!CLOUD || !isRemote(url)) return 'full'
  const res = await fetch(
    `https://res.cloudinary.com/${CLOUD}/image/fetch/e_trim:10/fl_getinfo/${encodeURIComponent(url)}`,
    { signal: AbortSignal.timeout(20_000) },
  ).catch(() => null)
  if (res?.headers.get('x-cld-error')?.startsWith('Entire image was trimmed')) return 'blank'
  if (!res?.ok) return 'full'
  const { input, output } = (await res.json()) as Record<
    'input' | 'output',
    { width: number; height: number }
  >
  // Un logo sur un fond uni perd aussi ses côtés : ce n'est pas une bande, on le laisse entier.
  const isStrip = output.width >= input.width * 0.9 && output.height * 3.2 < output.width
  return isStrip ? 'strip' : 'full'
}

/**
 * Proxy l'image entière (sans recadrage) via Cloudinary — sert à charger une
 * source distante avec CORS activé (Access-Control-Allow-Origin: *) pour
 * pouvoir l'exporter sur un canvas (cropper admin).
 */
export function cloudinaryProxy(url: string, width: number): string {
  if (!CLOUD || !isRemote(url)) return url
  return `https://res.cloudinary.com/${CLOUD}/image/fetch/w_${width},f_auto,q_auto/${encodeURIComponent(url)}`
}
