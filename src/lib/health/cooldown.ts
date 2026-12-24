import { createServiceClient } from '@/lib/supabase/service'
import { CRON_LOG_SOURCE, REMEDY_COOLDOWN_MIN, type TriggerableCron } from './remedies'

/** Minutes à attendre avant de pouvoir relancer ce robot, passé à `lastRunAt`. */
export function cooldownLeft(
  cron: TriggerableCron,
  lastRunAt: string | null | undefined,
  nowMs = Date.now(),
): number {
  if (!lastRunAt) return 0
  const elapsed = (nowMs - Date.parse(lastRunAt)) / 60_000
  return Math.max(0, Math.ceil(REMEDY_COOLDOWN_MIN[cron] - elapsed))
}

/** La même chose, lue dans la base au moment du clic : passages planifiés compris. */
export async function minutesBeforeRerun(cron: TriggerableCron): Promise<number> {
  const { data } = await createServiceClient()
    .from('scrape_log')
    .select('started_at')
    .eq('source', CRON_LOG_SOURCE[cron])
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return cooldownLeft(cron, data?.started_at)
}
