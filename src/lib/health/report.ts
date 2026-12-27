import { sharedCache } from '@/lib/cache'
import { runDataHealthChecks } from '@/lib/health/checks'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * Le rapport des données, gardé dix minutes. Il ouvre de vraies pages et de vrais liens :
 * le refaire à chaque ouverture de l'administration chargeait la base pour rien.
 * Un robot qui finit son passage le périme (`logScrapeRun`).
 *
 * Service role : certains contrôles lisent des tables fermées au public.
 */
export const getHealthReport = sharedCache(
  () => runDataHealthChecks(createServiceClient()),
  ['health-report'],
  { tags: ['health'], revalidate: 600 },
)
