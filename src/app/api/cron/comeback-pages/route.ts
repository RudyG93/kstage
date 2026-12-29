import { NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/cron/auth'
import { refreshReleasePages } from '@/lib/scrapers/release-pages'
import { logScrapeRun } from '@/lib/scrapers/scrape-log'
import { createServiceClient } from '@/lib/supabase/service'

// Une quarantaine de lectures du wiki, puis autant de demandes à YouTube.
export const maxDuration = 300

export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const supabase = createServiceClient()
  const startedAt = new Date().toISOString()
  const source = 'release_pages'
  try {
    const apiKey = process.env.YOUTUBE_API_KEY
    if (!apiKey) throw new Error('YOUTUBE_API_KEY manquante')
    const result = await refreshReleasePages(supabase, apiKey)
    const status = !result.error ? 'ok' : result.releases > 0 ? 'partial' : 'error'
    await logScrapeRun(supabase, {
      source,
      status,
      startedAt,
      errorMsg: result.error,
      details: { ...result },
    })
    return NextResponse.json(result, { status: status === 'error' ? 500 : 200 })
  } catch (e) {
    const errorMsg = e instanceof Error ? e.message : String(e)
    await logScrapeRun(supabase, { source, status: 'error', startedAt, errorMsg })
    return NextResponse.json({ error: errorMsg }, { status: 500 })
  }
}
