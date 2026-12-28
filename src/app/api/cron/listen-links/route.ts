import { NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/cron/auth'
import { linkNewReleases, type ListenResult } from '@/lib/scrapers/apple-music'
import { refreshWikiDiscs, type WikiDiscsResult } from '@/lib/scrapers/kpop-wiki/disc-pages'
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

  const wikiStartedAt = new Date().toISOString()
  const wiki: WikiDiscsResult = await refreshWikiDiscs(supabase).catch((e: unknown) => ({
    pages: 0,
    discs: 0,
    added: [],
    removed: 0,
    error: e instanceof Error ? e.message : String(e),
  }))
  const wikiStatus = !wiki.error ? 'ok' : wiki.discs > 0 ? 'partial' : 'error'
  await logScrapeRun(supabase, {
    source: 'wiki_discs',
    status: wikiStatus,
    startedAt: wikiStartedAt,
    errorMsg: wiki.error,
    details: { ...wiki },
  })
  const failed = status === 'error' || wikiStatus === 'error'
  return NextResponse.json({ ...result, wiki }, { status: failed ? 500 : 200 })
}
