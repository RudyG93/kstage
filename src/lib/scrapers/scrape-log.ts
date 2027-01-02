import { revalidateTag } from 'next/cache'
import type { Json } from '@/types/database'
import { trafficSoFar, type ServiceClient } from '@/lib/supabase/service'

export type ScrapeStatus = 'ok' | 'partial' | 'error'

type Tag = 'events' | 'groups' | 'members'
const EVENTS: readonly Tag[] = ['events']
const NOTHING: readonly Tag[] = []

/**
 * Ce que chaque robot change dans les listes gardées en mémoire (`sharedCache`). Un robot absent
 * d'ici les vide toutes : un oubli coûte une lecture de trop, jamais une page en retard.
 *
 * Chacun vidait tout, trente fois par jour, même la sauvegarde : la page suivante relisait 2 Mo de
 * base, sur les 5 Go offerts par mois (2027-01-02).
 */
const REFRESHES: Partial<Record<string, readonly Tag[]>> = {
  youtube: EVENTS,
  recover_mvs: EVENTS,
  release_pages: EVENTS,
  apple_music: EVENTS,
  music_shows: EVENTS,
  aired_shows: EVENTS,
  kpopofficial: EVENTS,
  wikipedia: EVENTS,
  kpop_wiki_concerts: EVENTS,
  kopis: EVENTS,
  // Discographies, sauvegarde, envois : aucune liste gardée ne les lit.
  apple_albums: NOTHING,
  wiki_discs: NOTHING,
  discography: NOTHING,
  backup: NOTHING,
  data_health: NOTHING,
  notify_comebacks: NOTHING,
  send_digest: NOTHING,
}
const EVERYTHING: readonly Tag[] = ['events', 'groups', 'members']

/**
 * Écrit une ligne d'audit par run de cron dans `scrape_log` (deny-all RLS :
 * seuls les crons en service_role écrivent — cf. migration 0024).
 *
 * Sémantique des statuts (cf. SCRAPING.md §6) :
 * - `ok`      : run nominal.
 * - `partial` : run dégradé mais exploitable (une partie des sources en échec,
 *               ou pages fetchées mais 0 entrée parsée = signature d'un
 *               changement de markup).
 * - `error`   : run inexploitable (0 source/page OK) — la route renvoie 500
 *               pour que le dashboard Vercel Crons montre l'échec.
 *
 * Ne throw jamais : le logging ne doit pas faire échouer un run par ailleurs
 * sain.
 */
export async function logScrapeRun(
  supabase: ServiceClient,
  entry: {
    source: string
    status: ScrapeStatus
    startedAt: string
    errorMsg?: string | null
    details?: Record<string, unknown>
  },
): Promise<void> {
  const { error } = await supabase.from('scrape_log').insert({
    source: entry.source,
    status: entry.status,
    error_msg: entry.errorMsg ?? null,
    started_at: entry.startedAt,
    ended_at: new Date().toISOString(),
    // Les shapes appelantes (counts par source, erreurs) sont toutes
    // JSON-sérialisables ; le cast évite la friction structurelle avec Json.
    details: { ...entry.details, traffic: trafficSoFar(supabase) } as Json,
  })
  if (error) console.error(`[scrape-log] insert failed: ${error.message}`)

  // Fin de run = le point de passage commun de TOUS les crons scraping →
  // invalide le data cache public (listes /groups, next event, releases —
  // audit perf 2026-08-20) dès qu'un run a pu écrire. try/catch : hors
  // runtime Next (scripts tsx locaux qui loggent aussi), revalidateTag jette.
  try {
    revalidateTag('health', { expire: 0 })
  } catch {
    // Script local, sans cache Next.
  }
  if (entry.status !== 'error') {
    try {
      // 2e arg requis en Next 16 : { expire: 0 } = purge immédiate.
      for (const tag of REFRESHES[entry.source] ?? EVERYTHING) revalidateTag(tag, { expire: 0 })
    } catch {
      // Contexte sans store Next (script local) : rien à invalider.
    }
  }
}
