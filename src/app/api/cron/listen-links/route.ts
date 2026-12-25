import { NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/cron/auth'
import { linkNewReleases, type ListenResult } from '@/lib/scrapers/apple-music'
import { logScrapeRun } from '@/lib/scrapers/scrape-log'
import { createServiceClient } from '@/lib/supabase/service'

// Le soir, une fois les sorties du jour en ligne : la Corée publie à 18 h.
export const maxDuration = 300

export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const supabase = createServiceClient()
  const startedAt = new Date().toISOString()
  const result: ListenResult = await linkNewReleases(supabase).catch((e: unknown) => ({
    searched: 0,
    found: [],
    missing: [],
    error: e instanceof Error ? e.message : String(e),
  }))
  const status = !result.error ? 'ok' : result.searched > 0 ? 'partial' : 'error'
  await logScrapeRun(supabase, {
    source: 'apple_music',
    status,
    startedAt,
    errorMsg: result.error,
    details: { ...result },
  })
  return NextResponse.json(result, { status: status === 'error' ? 500 : 200 })
}
