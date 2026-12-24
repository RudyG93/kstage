import { evaluateSourceHealth, type SourceCheck } from '@/lib/monitoring/health'
import { createServiceClient } from '@/lib/supabase/service'

/** Un passage de robot, tel qu'écrit dans `scrape_log`. */
export interface Run {
  id: string
  source: string
  status: string
  started_at: string
  error_msg: string | null
  details: unknown
}

/**
 * Les passages des 7 derniers jours, du plus récent au plus ancien (la fenêtre de
 * `/api/cron/monitor`). `null` : journal illisible. Service role : page gardée.
 */
export async function getRecentRuns(): Promise<Run[] | null> {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const { data, error } = await createServiceClient()
    .from('scrape_log')
    .select('id, source, status, started_at, error_msg, details')
    .gte('started_at', since)
    .order('started_at', { ascending: false })
    .limit(500)
  return error ? null : data
}

/** L'état de chaque source, comme le verrait le contrôle quotidien à cet instant. */
export async function getSourceHealth(): Promise<SourceCheck[] | null> {
  const runs = await getRecentRuns()
  return runs && evaluateSourceHealth(runs, new Date()).checks
}
