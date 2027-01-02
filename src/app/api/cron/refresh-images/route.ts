import { NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/cron/auth'
import { fillPortraits, portraitsBroken, type PortraitsSummary } from '@/lib/images/fill-portraits'
import { refreshGroupImages } from '@/lib/images/group-image'
import { photosBroken, refreshMemberPhotos, refreshYtBanners } from '@/lib/images/refresh'
import { logScrapeRun } from '@/lib/scrapers/scrape-log'
import { createServiceClient } from '@/lib/supabase/service'

// Les images, chaque jour :
//   1. les bandeaux, depuis la chaîne YouTube de chaque groupe ;
//   2. les portraits, chez Fandom (~100 membres par jour, à tour de rôle) ;
//   3. les portraits manquants, chez Wikimedia Commons ;
//   4. l'image de chaque artiste : son dernier clip, ou son portrait (`group-image.ts`).
// Dans cet ordre : un soliste prend le portrait qui vient d'arriver.
// `?photo_batch=N` : pour un essai.

export const maxDuration = 300
/** Les bandeaux prennent plus ou moins longtemps, et l'image de chaque artiste vient après. */
const PORTRAITS_UNTIL_MS = 240_000

export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()
  const startedAt = new Date().toISOString()
  const photoBatch = Number(new URL(req.url).searchParams.get('photo_batch') ?? '0') || undefined

  const youtubeKey = process.env.YOUTUBE_API_KEY
  const banners = youtubeKey
    ? await refreshYtBanners(supabase, youtubeKey)
    : { channels: 0, updated: 0, avatars: 0, sharedOnly: 0, units: 0 }

  const photos = await refreshMemberPhotos(supabase, { batch: photoBatch })

  // Après Fandom : ce qu'il refuse ou n'a pas, Wikimedia Commons l'a parfois.
  let portraits: PortraitsSummary | null = null
  let portraitsError: string | null = null
  try {
    portraits = await fillPortraits(supabase, Date.parse(startedAt) + PORTRAITS_UNTIL_MS)
    if (portraitsBroken(portraits))
      portraitsError = `${portraits.failures} échecs (${portraits.firstError})`
  } catch (e) {
    portraitsError = e instanceof Error ? e.message : String(e)
  }

  const images = await refreshGroupImages(supabase, { youtubeKey }).catch((e: unknown) => ({
    checked: 0,
    updated: [],
    without: [],
    errors: [e instanceof Error ? e.message : String(e)],
  }))

  const summary = { banners, photos, portraits, images }

  // Ce qui dégrade un passage, c'est ce qui l'a empêché de travailler, pas une donnée à
  // corriger : un statut qui crie au loup n'est plus lu.
  const reasons = [
    images.errors.length > 0
      ? `images: ${images.errors.length} échecs (${images.errors[0]})`
      : null,
    photos.apiBlocked ? 'fandom api.php 403 — re-router la phase photos' : null,
    photos.batchFailures > 0 ? `fandom: ${photos.batchFailures} lots injoignables` : null,
    photos.apiErrors > 0 ? `fandom: ${photos.apiErrors} réponses non-2xx` : null,
    photosBroken(photos) && photos.failures > 0
      ? `photos: ${photos.failures} échecs, ${photos.updated} réussies (${photos.firstError})`
      : null,
    portraitsError && `portraits libres: ${portraitsError}`,
  ].filter(Boolean)
  const isDegraded = images.errors.length > 0 || photosBroken(photos) || portraitsError !== null

  await logScrapeRun(supabase, {
    source: 'refresh_images',
    status: isDegraded ? 'partial' : 'ok',
    startedAt,
    errorMsg: reasons.length > 0 ? reasons.join(' ; ') : null,
    details: summary,
  })

  return NextResponse.json({ ok: true, ...summary })
}
