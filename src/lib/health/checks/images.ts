// Images et liens : fichiers trop lourds, adresses mortes, liens Spotify douteux.
import { faceCrop } from '@/lib/images/cloudinary'
import { isConsistentRiffSize, isValidWebpHeader } from '@/lib/images/upload'
import type { ServiceClient } from '@/lib/supabase/service'
import { SAMPLE_MAX, type HealthCheck, type HealthContext } from './context'

// Seuil « objet Storage surdimensionné » : au-delà, l'avatar pèse plus que la
// page qui l'affiche (et >10 Mo casse Cloudinary fetch).
const OVERSIZED_BYTES = 400_000

// Échantillon d'URLs d'images par colonne, testées en HEAD (audit 2026-08-20 :
// la seule dérive « image cassée » détectable l'était par l'œil de Rudy — 18/90
// maxres YouTube en 404). ~15 URLs par colonne, timeout court : le monitor
// quotidien absorbe ~75 requêtes sans peser.
const DEAD_URL_SAMPLE = 15
const DEAD_URL_TIMEOUT_MS = 5_000

async function sampleDeadImageUrls(
  urls: readonly { url: string; label: string }[],
): Promise<string[]> {
  const results = await Promise.all(
    urls.map(async ({ url, label }) => {
      try {
        // Webp self-hosté : valider le CONTENU (signature RIFF/WEBP via Range),
        // pas juste le statut — incident 2026-08-20 : 180 objets corrompus par
        // la couche upload du runtime Vercel étaient servis HTTP 200 mais
        // rejetés par les navigateurs et Cloudinary.
        if (url.includes('/storage/v1/object/public/') && url.includes('.webp')) {
          const res = await fetch(url, {
            headers: { Range: 'bytes=0-15' },
            signal: AbortSignal.timeout(DEAD_URL_TIMEOUT_MS),
          })
          if (!res.ok && res.status !== 206) return `${label} — HTTP ${res.status} — ${url}`
          const head = Buffer.from(await res.arrayBuffer())
          if (!isValidWebpHeader(head)) return `${label} — webp corrompu (header) — ${url}`
          // Taille totale via Content-Range (« bytes 0-15/83391 ») : la
          // corruption U+FFFD peut gonfler le CORPS en laissant le header
          // intact (cas 9b31e537, 2026-08-20) — riff_size + 8 doit = total.
          const total = Number(res.headers.get('content-range')?.split('/')[1] ?? 0)
          if (total > 0 && !isConsistentRiffSize(head, total))
            return `${label} — webp corrompu (taille RIFF ${head.readUInt32LE(4) + 8} ≠ ${total}) — ${url}`
          return null
        }
        const res = await fetch(url, {
          method: 'HEAD',
          signal: AbortSignal.timeout(DEAD_URL_TIMEOUT_MS),
        })
        // Certains CDN refusent HEAD (405) : re-tester en GET avant de flagger.
        if (res.status === 405) {
          const get = await fetch(url, { signal: AbortSignal.timeout(DEAD_URL_TIMEOUT_MS) })
          return get.ok ? null : `${label} — HTTP ${get.status} — ${url}`
        }
        return res.ok ? null : `${label} — HTTP ${res.status} — ${url}`
      } catch {
        // Timeout/réseau : ne pas flagger (transitoire ≠ mort) — le check vise
        // les 404 durables, pas la météo réseau du runner.
        return null
      }
    }),
  )
  return results.filter((r): r is string => r !== null)
}

async function listBucketOversized(supabase: ServiceClient, bucket: string) {
  const hits: { name: string; size: number }[] = []
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage.from(bucket).list('', { limit: 1000, offset })
    if (error) throw new Error(`storage ${bucket}: ${error.message}`)
    for (const o of data ?? []) {
      const size = (o.metadata as { size?: number } | null)?.size ?? 0
      if (size > OVERSIZED_BYTES) hits.push({ name: `${bucket}/${o.name}`, size })
    }
    if (!data || data.length < 1000) break
  }
  return hits
}

const WEEK_MS = 7 * 86_400_000

/** Le robot MusicBrainz relit chaque artiste une fois par semaine, et doute parfois. */
export async function doubtfulSpotifyLinks({
  supabase,
  now,
}: HealthContext): Promise<HealthCheck[]> {
  const { data: runs } = await supabase
    .from('scrape_log')
    .select('details')
    .eq('source', 'discography')
    .gte('started_at', new Date(now.getTime() - WEEK_MS).toISOString())
  const names = new Set(
    (runs ?? []).flatMap(
      ({ details }) => (details as { doubtful?: string[] } | null)?.doubtful ?? [],
    ),
  )
  return [
    {
      id: 'spotify_link_mismatch',
      label: 'Liens Spotify vers un autre artiste',
      severity: 'warn',
      count: names.size,
      sample: [...names].slice(0, SAMPLE_MAX),
    },
  ]
}

// Objets Storage surdimensionnés (>400 Ko), scindés référencés/orphelins
// (2026-08-07 : le check comptait 23 orphelins jamais servis — signal pollué,
// le remède reprocess-oversized-photos refusait à juste titre d'y toucher).
// Référencé = pointé par members.photo_url ou groups.image_url → image
// réellement servie trop lourde = pipeline cassé, à corriger vite.
export async function oversizedPhotos({
  supabase,
  groups,
  members,
}: HealthContext): Promise<HealthCheck[]> {
  const checks: HealthCheck[] = []
  const referenced = new Set<string>()
  const objectName = (url: string | null, bucket: string) => {
    if (!url) return null
    const marker = `/object/public/${bucket}/`
    const i = url.indexOf(marker)
    if (i === -1) return null
    return `${bucket}/${decodeURIComponent(url.slice(i + marker.length).split('?')[0])}`
  }
  for (const m of members) {
    const n = objectName(m.photo_url, 'member-photos')
    if (n) referenced.add(n)
  }
  for (const g of groups) {
    const n = objectName(g.image_url, 'group-photos')
    if (n) referenced.add(n)
  }
  const oversized = [
    ...(await listBucketOversized(supabase, 'member-photos')),
    ...(await listBucketOversized(supabase, 'group-photos')),
  ].sort((a, b) => b.size - a.size)
  const served = oversized.filter((o) => referenced.has(o.name))
  const orphans = oversized.filter((o) => !referenced.has(o.name))
  checks.push({
    id: 'oversized_photos',
    label: 'Photos trop lourdes (plus de 400 Ko)',
    severity: 'warn',
    count: served.length,
    sample: served.slice(0, SAMPLE_MAX).map((o) => `${o.name} — ${(o.size / 1e6).toFixed(2)} Mo`),
  })
  checks.push({
    id: 'oversized_orphans',
    label: 'Fichiers lourds qui ne servent plus',
    severity: 'info',
    count: orphans.length,
    sample: orphans.slice(0, SAMPLE_MAX).map((o) => `${o.name} — ${(o.size / 1e6).toFixed(2)} Mo`),
  })
  return checks
}

// URLs d'images MORTES, échantillonnées par colonne (audit 2026-08-20 :
// 18/90 maxres YouTube en 404, détectées uniquement à l'œil jusqu'ici).
// ~15 URLs random par colonne + les maxres des 15 MVs les plus récents (les
// héros home//mvs les construisent depuis le videoId).
export async function deadImageUrls({
  supabase,
  groups,
  members,
}: HealthContext): Promise<HealthCheck[]> {
  const pick = <T>(rows: readonly T[], n: number): T[] => {
    const a = [...rows]
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a.slice(0, n)
  }
  const { data: recentMvs } = await supabase
    .from('events')
    .select('source_url')
    .eq('type', 'mv')
    .eq('hidden', false)
    .order('start_at', { ascending: false })
    .limit(DEAD_URL_SAMPLE)
  const ytId = (u: string | null) =>
    u?.match(/(?:youtu\.be\/|[?&]v=|\/embed\/)([\w-]{11})/)?.[1] ?? null
  const samples: { url: string; label: string }[] = [
    ...pick(
      groups.filter((g) => g.image_url),
      DEAD_URL_SAMPLE,
    ).map((g) => ({
      url: g.image_url!,
      label: `groups.image_url (${g.slug})`,
    })),
    ...pick(
      groups.filter((g) => g.image_landscape),
      DEAD_URL_SAMPLE,
    ).map((g) => ({
      url: g.image_landscape!,
      label: `groups.image_landscape (${g.slug})`,
    })),
    ...pick(
      groups.filter((g) => g.banner_yt_url),
      DEAD_URL_SAMPLE,
    ).map((g) => ({
      url: g.banner_yt_url!,
      label: `groups.banner_yt_url (${g.slug})`,
    })),
    ...pick(
      members.filter((m) => m.photo_url),
      DEAD_URL_SAMPLE,
    ).map((m) => ({ url: m.photo_url!, label: `members.photo_url (${m.slug ?? m.id})` })),
    ...(recentMvs ?? [])
      .map((e) => ytId(e.source_url))
      .filter((id): id is string => id !== null)
      .map((id) => ({
        url: `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
        label: 'mv maxres (héros)',
      })),
  ]
  const dead = await sampleDeadImageUrls(samples)
  return [
    {
      id: 'dead_image_urls',
      label: `Images qui ne s’affichent plus (${samples.length} testées au hasard)`,
      severity: 'warn',
      count: dead.length,
      sample: dead.slice(0, SAMPLE_MAX),
    },
  ]
}

/** Il sert toutes les images du site. Sa formule gratuite a une limite par mois. */
export async function cloudinaryDown({ groups }: HealthContext): Promise<HealthCheck[]> {
  const image = groups.find(({ image_url }) => image_url)?.image_url
  const answer =
    image &&
    (await fetch(faceCrop(image, 64, 64), { signal: AbortSignal.timeout(20_000) }).catch(
      (error: unknown) => ({ ok: false, status: String(error) }),
    ))
  const isDown = Boolean(answer && !answer.ok)
  return [
    {
      id: 'cloudinary_down',
      label: 'Cloudinary ne sert plus les images',
      severity: 'warn',
      count: isDown ? 1 : 0,
      sample: isDown && answer ? [`réponse ${answer.status}`] : [],
    },
  ]
}
