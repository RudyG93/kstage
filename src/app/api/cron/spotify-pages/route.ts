import { NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/cron/auth'
import { logScrapeRun } from '@/lib/scrapers/scrape-log'
import {
  refreshSpotifyPages,
  spotifyReader,
  type SpotifyPagesResult,
} from '@/lib/scrapers/spotify-pages'
import { spotifyPausedUntil, spotifyToken } from '@/lib/spotify'
import { createServiceClient } from '@/lib/supabase/service'

export const maxDuration = 300

export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const supabase = createServiceClient()
  const startedAt = new Date().toISOString()
  const empty = (error: string | null, quota: number | null = null): SpotifyPagesResult => ({
    read: 0,
    requests: 0,
    pages: 0,
    linked: [],
    unknown: [],
    quota,
    error,
  })
  const pausedUntil = await spotifyPausedUntil(supabase)
  const token = pausedUntil ? null : await spotifyToken()
  const result = pausedUntil
    ? empty(null, Math.ceil((pausedUntil.getTime() - Date.now()) / 1000))
    : token
      ? await refreshSpotifyPages(supabase, spotifyReader(token)).catch((e: unknown) =>
          empty(e instanceof Error ? e.message : String(e)),
        )
      : empty('Spotify refuse nos identifiants')
  const status = !result.error ? 'ok' : result.read > 0 ? 'partial' : 'error'
  await logScrapeRun(supabase, {
    source: 'spotify_pages',
    status,
    startedAt,
    errorMsg: result.error,
    details: { ...result },
  })
  return NextResponse.json(result, { status: status === 'error' ? 500 : 200 })
}
