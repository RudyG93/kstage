// Plomberie : sources muettes, runs en échec, notifications, erreurs serveur.
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { Traffic } from '@/lib/supabase/service'
import { SAMPLE_MAX, type HealthCheck, type HealthContext } from './context'

// Sources muettes (>48 h sans scrape). Restreint à youtube_api : les
// autres types (community, music shows agrégés) ne stampent pas
// last_scraped_at par design — les inclure = bruit permanent (vérifié sur
// prod au premier run : « community suggestions — jamais »).
export async function staleSources({ supabase, now }: HealthContext): Promise<HealthCheck[]> {
  const cutoff = new Date(now.getTime() - 48 * 3_600_000).toISOString()
  const sources = await fetchAllRows((from, to) =>
    supabase
      .from('sources')
      .select('name, last_scraped_at')
      .eq('type', 'youtube_api')
      // Une chaîne détachée (mauvais artiste) n'est plus lue, et c'est voulu.
      .not('group_id', 'is', null)
      .or(`last_scraped_at.is.null,last_scraped_at.lt.${cutoff}`)
      .order('id')
      .range(from, to),
  )
  return [
    {
      id: 'stale_sources',
      label: 'Chaînes YouTube non lues depuis 48 h',
      severity: 'warn',
      count: sources.length,
      sample: sources
        .slice(0, SAMPLE_MAX)
        .map((s) => `${s.name} — ${s.last_scraped_at ?? 'jamais'}`),
    },
  ]
}

// Erreurs scrape_log récentes (48 h).
export async function recentScrapeErrors({ supabase, now }: HealthContext): Promise<HealthCheck[]> {
  const since = new Date(now.getTime() - 48 * 3_600_000).toISOString()
  const { data: logs } = await supabase
    .from('scrape_log')
    .select('source, status, started_at, error_msg')
    .neq('status', 'ok')
    .gte('started_at', since)
    .order('started_at', { ascending: false })
    .limit(100)
  return [
    {
      id: 'scrape_errors_recent',
      label: 'Passages de robots en échec (48 h)',
      severity: 'info',
      count: (logs ?? []).length,
      sample: (logs ?? [])
        .slice(0, SAMPLE_MAX)
        .map((l) => `${l.source} ${l.status} — ${l.started_at.slice(0, 16)} ${l.error_msg ?? ''}`),
    },
  ]
}

/**
 * Avant compression : environ 12 Mo de trafic. Un passage tient d'habitude sous vingt, et tous
 * ensemble ils partagent 5 Go par mois avec les visiteurs.
 */
const HEAVY_MEGABYTES = 60
/** Quatre heures de calcul par mois, chez Vercel, font huit minutes par jour pour tout le site. */
const HEAVY_CPU_SECONDS = 60

/**
 * Le robot des clips relisait tous les membres pour chaque chaîne de soliste, et personne ne l'a vu
 * avant le mail de Supabase (2027-01-02).
 */
export async function heavyRobots({ supabase, now }: HealthContext): Promise<HealthCheck[]> {
  const since = new Date(now.getTime() - 24 * 3_600_000).toISOString()
  const { data: runs } = await supabase
    .from('scrape_log')
    .select('source, started_at, traffic:details->traffic')
    .gte('started_at', since)
    .order('started_at', { ascending: false })
    .limit(200)
  const heavy = (runs ?? []).flatMap(({ source, started_at, traffic }) => {
    const { megabytes = 0, cpuSeconds = 0 } = (traffic ?? {}) as Partial<Traffic>
    return megabytes > HEAVY_MEGABYTES || cpuSeconds > HEAVY_CPU_SECONDS
      ? [`${source} — ${megabytes} Mo, ${cpuSeconds} s de calcul (${started_at.slice(5, 16)})`]
      : []
  })
  return [
    {
      id: 'heavy_robots',
      label: 'Robots trop gourmands (24 h)',
      severity: 'warn',
      count: heavy.length,
      sample: heavy.slice(0, SAMPLE_MAX),
    },
  ]
}

// Boucle de notification MORTE (2026-08-23).
//
// Les 28 checks précédents regardent la DONNÉE ; aucun ne regardait la
// plomberie. Constaté en prod : `push_subscriptions` vidée sans que le code
// d'envoi l'ait fait (`removed: 0` partout), les crons tournant « ok » avec
// `candidates: 0` — un succès qui ne dit rien, et une panne muette pendant
// deux jours. Un abonné qui disparaît doit se voir.
export async function pushLoopDead({ supabase, now }: HealthContext): Promise<HealthCheck[]> {
  const { count: subs } = await supabase
    .from('push_subscriptions')
    .select('*', { count: 'exact', head: true })
  const sinceIso = new Date(now.getTime() - 7 * 24 * 3_600_000).toISOString()
  const { data: sendRuns } = await supabase
    .from('scrape_log')
    .select('source, started_at, details')
    .in('source', ['send_digest', 'notify_comebacks'])
    .gte('started_at', sinceIso)
    .order('started_at', { ascending: false })
    .limit(30)

  const runs = sendRuns ?? []
  const lastSend = runs.find((r) => {
    const d = r.details as { sent?: number } | null
    return (d?.sent ?? 0) > 0
  })
  // Une file vide alors que des envois ont réussi dans la semaine = les
  // abonnements ont disparu entre deux runs. Sans abonné DEPUIS TOUJOURS,
  // il n'y a rien à signaler : personne n'a encore activé les notifs.
  const brokeRecently = (subs ?? 0) === 0 && Boolean(lastSend)
  return [
    {
      id: 'push_loop_dead',
      label: 'Notifications envoyées sans plus aucun abonné',
      severity: 'warn',
      count: brokeRecently ? 1 : 0,
      sample: brokeRecently
        ? [
            `push_subscriptions = 0 ; dernier envoi réussi : ${lastSend!.source} ${lastSend!.started_at.slice(0, 16)}`,
            `runs d'envoi sur 7 j : ${runs.length} (tous à candidates: 0 depuis)`,
          ]
        : [],
    },
  ]
}

// Erreurs serveur des 24 h (2026-08-23).
//
// `scrape_errors_recent` ne regarde que les crons ; une exception dans une
// page ou une server action n'apparaissait nulle part. Pas d'agrégat par
// route : à trois comptes il n'y a rien à agréger, l'échantillon brut est
// plus utile qu'un top.
export async function serverErrors({ supabase, now }: HealthContext): Promise<HealthCheck[]> {
  const since = new Date(now.getTime() - 24 * 3_600_000).toISOString()
  // `count: 'exact'` et non `rows.length` : la requête ramène 50 lignes pour
  // l'échantillon, et compter ces lignes-là affichait « 50 » qu'il y en ait
  // 50 ou 5 000. Le chiffre est resté figé à 50 pendant un mois — un
  // indicateur qui ne bouge jamais n'informe plus, il décore.
  const { data: errors, count: total } = await supabase
    .from('error_log')
    .select('message, path, route_type, created_at', { count: 'exact' })
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(50)
  const rows = errors ?? []
  return [
    {
      id: 'server_errors_24h',
      label: 'Erreurs du site (24 h)',
      severity: 'warn',
      count: total ?? rows.length,
      sample: rows
        .slice(0, 5)
        .map(
          (e) =>
            `${e.created_at.slice(5, 16)} ${e.route_type ?? '?'} ${e.path ?? '?'} — ${e.message.slice(0, 120)}`,
        ),
    },
  ]
}
