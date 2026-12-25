import { NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/cron/auth'
import { linkJapanTickets, type TicketResult } from '@/lib/scrapers/lawson-ticket'
import { logScrapeRun } from '@/lib/scrapers/scrape-log'
import { createServiceClient } from '@/lib/supabase/service'

// Après la lecture des tournées : une date ajoutée le matin a son lien le jour même.
export const maxDuration = 300

export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const supabase = createServiceClient()
  const startedAt = new Date().toISOString()
  const result: TicketResult = await linkJapanTickets(supabase).catch((e: unknown) => ({
    artists: 0,
    found: [],
    waiting: [],
    error: e instanceof Error ? e.message : String(e),
  }))
  const status = !result.error ? 'ok' : result.artists > 0 ? 'partial' : 'error'
  await logScrapeRun(supabase, {
    source: 'lawson_ticket',
    status,
    startedAt,
    errorMsg: result.error,
    details: { ...result },
  })
  return NextResponse.json(result, { status: status === 'error' ? 500 : 200 })
}
