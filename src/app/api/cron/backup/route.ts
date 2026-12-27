import { NextResponse } from 'next/server'
import { pack, readCatalogue } from '@/lib/backup/catalogue'
import { copyToCloudinary, keepInSupabase } from '@/lib/backup/store'
import { isAuthorizedCron } from '@/lib/cron/auth'
import { logScrapeRun, type ScrapeStatus } from '@/lib/scrapers/scrape-log'
import { createServiceClient } from '@/lib/supabase/service'

// Après les sorties, les concerts et les images du jour.
export const maxDuration = 300

const text = (e: unknown) => (e instanceof Error ? e.message : String(e))

export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const supabase = createServiceClient()
  const startedAt = new Date().toISOString()
  let status: ScrapeStatus = 'ok'
  let errorMsg: string | null = null
  let details: Record<string, unknown> = {}
  try {
    const backup = await readCatalogue(supabase)
    const file = pack(backup)
    const rows = Object.fromEntries(Object.entries(backup.tables).map(([t, r]) => [t, r.length]))
    details = { rows, bytes: file.byteLength, ...(await keepInSupabase(supabase, file, startedAt)) }
    try {
      details.elsewhere = await copyToCloudinary(file)
    } catch (e) {
      // La première copie est faite : ce passage n'est pas perdu.
      status = 'partial'
      errorMsg = text(e)
    }
  } catch (e) {
    status = 'error'
    errorMsg = text(e)
  }
  await logScrapeRun(supabase, { source: 'backup', status, startedAt, errorMsg, details })
  return NextResponse.json(
    { ...details, error: errorMsg },
    { status: status === 'error' ? 500 : 200 },
  )
}
