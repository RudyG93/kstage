import { NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/cron/auth'
import { logScrapeRun } from '@/lib/scrapers/scrape-log'
import { addSubUnits } from '@/lib/scrapers/new-sub-units'
import { addSoloists } from '@/lib/scrapers/soloists'
import { createServiceClient } from '@/lib/supabase/service'

export const maxDuration = 300

export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const supabase = createServiceClient()
  const startedAt = new Date().toISOString()
  const source = 'soloists'
  try {
    const apiKey = process.env.YOUTUBE_API_KEY
    if (!apiKey) throw new Error('YOUTUBE_API_KEY manquante')
    const subUnits = await addSubUnits(supabase)
    const result = await addSoloists(supabase, apiKey)
    const errors = [...subUnits.errors, ...result.errors]
    const status = result.read === 0 ? 'error' : errors.length > 0 ? 'partial' : 'ok'
    await logScrapeRun(supabase, {
      source,
      status,
      startedAt,
      errorMsg:
        result.read === 0 ? 'Kpop Wiki ne répond pas' : errors.slice(0, 3).join(' ; ') || null,
      details: { ...result, sub_units: { ...subUnits } },
    })
    return NextResponse.json({ ...result, subUnits }, { status: status === 'error' ? 500 : 200 })
  } catch (e) {
    const errorMsg = e instanceof Error ? e.message : String(e)
    await logScrapeRun(supabase, { source, status: 'error', startedAt, errorMsg })
    return NextResponse.json({ error: errorMsg }, { status: 500 })
  }
}
