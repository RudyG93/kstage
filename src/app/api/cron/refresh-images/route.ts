import { NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/cron/auth'
import { findFirstImages } from '@/lib/images/first-image'
import { spotifyPausedUntil, spotifyToken } from '@/lib/spotify'
import { fillPortraits, portraitsBroken, type PortraitsSummary } from '@/lib/images/fill-portraits'
import {
  photosBroken,
  NO_GROUP_IMAGES,
  refreshGroupImages,
  refreshMemberPhotos,
  refreshYtBanners,
} from '@/lib/images/refresh'
import { logScrapeRun } from '@/lib/scrapers/scrape-log'
import { createServiceClient } from '@/lib/supabase/service'

// Fraîcheur des images (quotidien depuis R4-B — la rotation photos membres a
// besoin du rythme journalier) : 3 phases, logique partagée dans
// src/lib/images/refresh.ts (le runner local one-off l'utilise aussi).
//   1. groups.image_url ← Spotify PAR ID + garde de nom (fini le search par
//      nom dont le repli items[0] a écrit « Weird Al » Yankovic sur WEi)
//   2. groups.banner_yt_url ← bannière YT de la chaîne exclusive (=w2560)
//   3. members.photo_url ← kpop.fandom, ~100 membres/jour en rotation
//   4. members.photo_url ← Wikimedia Commons, pour qui n'a pas de portrait à lui
// Deezer et TheAudioDB SUPPRIMÉS : par-nom donc même classe d'erreur que
// Weird Al, et TheAudioDB = les fanarts 2018-2021 dénoncés deux rounds de
// suite. Vercel Cron : GET + Authorization: Bearer ${CRON_SECRET}.
// `?limit=N` (groupes) et `?photo_batch=N` = overrides de test/one-off.

export const maxDuration = 300

// Spotify est le plafond le PLUS BAS de toute la chaîne d'ingestion : l'API a
// coupé 12 h 40 le 2026-08-21 (`Retry-After: 45 635`), emportant 254 groupes.
// Interroger les 173 groupes liés chaque jour rapportait 0 à 4 images — on en
// prend 40, les moins récemment vérifiés d'abord : le roster entier est couvert
// en ~5 jours, pour un quart des appels. La marge récupérée finance
// l'élargissement du roster, qui est la vraie contrainte produit.
const SPOTIFY_PAR_RUN = 40

export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()
  const token = await spotifyToken()
  if (!token) {
    return NextResponse.json({ error: 'Spotify credentials missing or invalid' }, { status: 500 })
  }

  const startedAt = new Date().toISOString()
  const url = new URL(req.url)
  const limit = Number(url.searchParams.get('limit') ?? '0') || SPOTIFY_PAR_RUN
  const photoBatch = Number(url.searchParams.get('photo_batch') ?? '0') || undefined

  // Quota atteint par un autre robot : les images d'artistes attendent demain, sans alerte.
  const images = (await spotifyPausedUntil(supabase))
    ? NO_GROUP_IMAGES
    : await refreshGroupImages(supabase, token, { limit })

  const ytKey = process.env.YOUTUBE_API_KEY
  const banners = ytKey
    ? await refreshYtBanners(supabase, ytKey)
    : { channels: 0, updated: 0, avatars: 0, sharedOnly: 0, units: 0 }

  // Sans image, un artiste n'est pas publié : on cherche encore chaque jour.
  const first = await findFirstImages(supabase, ytKey)

  const photos = await refreshMemberPhotos(supabase, { batch: photoBatch })

  // Après Fandom : ce qu'il refuse ou n'a pas, Wikimedia Commons l'a parfois.
  let portraits: PortraitsSummary | null = null
  let portraitsError: string | null = null
  try {
    portraits = await fillPortraits(supabase)
    if (portraitsBroken(portraits))
      portraitsError = `${portraits.failures} échecs (${portraits.firstError})`
  } catch (e) {
    portraitsError = e instanceof Error ? e.message : String(e)
  }

  const summary = { images, banners, first, photos, portraits }

  // Ce qui dégrade un run, c'est ce qui l'a EMPÊCHÉ de faire son travail — pas
  // une donnée connue à corriger. Avant le 2026-08-21 c'était l'inverse : un
  // seul nom d'artiste en coréen (StelLive) mettait le run en `partial` tous
  // les jours depuis le 16/08, donc le monitor en alerte, donc le job GitHub
  // rouge ; pendant qu'un run où **166 appels Spotify sur 167** avaient échoué
  // (quota) passait pour `ok` (2026-08-20 23:08). Même leçon que le `partial`
  // permanent de scrape-youtube : un statut qui crie au loup n'est plus lu.
  // Les mismatches restent visibles — details.images.mismatches et le check
  // `spotify_link_mismatch` de /admin/robots.
  const imagesBroken = images.aborted !== null || images.apiErrors > images.total / 4
  const degraded = imagesBroken || photosBroken(photos) || portraitsError !== null

  const reasons = [
    images.aborted?.reason === 'rate_limited'
      ? `spotify quota épuisé (retry-after ${images.aborted.retryAfterSec ?? '?'} s, ${images.aborted.skipped} groupes non tentés)`
      : null,
    images.aborted?.reason === 'auth' ? 'spotify 401/403 — credentials ou app restreinte' : null,
    images.apiErrors > images.total / 4 ? `spotify ${images.apiErrors} erreurs API` : null,
    photos.apiBlocked ? 'fandom api.php 403 — re-router la phase photos' : null,
    photos.batchFailures > 0 ? `fandom: ${photos.batchFailures} lots injoignables` : null,
    photos.apiErrors > 0 ? `fandom: ${photos.apiErrors} réponses non-2xx` : null,
    photosBroken(photos) && photos.failures > 0
      ? `photos: ${photos.failures} échecs, ${photos.updated} réussies (${photos.firstError})`
      : null,
    portraitsError && `portraits libres: ${portraitsError}`,
  ].filter(Boolean)

  await logScrapeRun(supabase, {
    source: 'refresh_images',
    status: degraded ? 'partial' : 'ok',
    startedAt,
    errorMsg: reasons.length > 0 ? reasons.join(' ; ') : null,
    details: summary,
  })

  return NextResponse.json({ ok: true, ...summary })
}
