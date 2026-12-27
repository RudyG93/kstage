import { NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/cron/auth'
import { refreshAppleAlbums, type AppleAlbumsResult } from '@/lib/scrapers/apple-albums'
import { logScrapeRun } from '@/lib/scrapers/scrape-log'
import { createServiceClient } from '@/lib/supabase/service'

export const maxDuration = 300

export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const supabase = createServiceClient()
  const startedAt = new Date().toISOString()
  const result: AppleAlbumsResult = await refreshAppleAlbums(supabase).catch((e: unknown) => ({
    read: 0,
    albums: 0,
    added: 0,
    removed: 0,
    linked: [],
    mismatched: [],
    error: e instanceof Error ? e.message : String(e),
  }))
  const status = !result.error ? 'ok' : result.read > 0 ? 'partial' : 'error'
  await logScrapeRun(supabase, {
    source: 'apple_albums',
    status,
    startedAt,
    errorMsg: result.error,
    details: { ...result },
  })
  return NextResponse.json(result, { status: status === 'error' ? 500 : 200 })
}
