// Monitoring actif du scraping — logique pure et
// testable (aucun I/O). Le cron /api/cron/monitor fournit les rows scrape_log
// récentes ; on évalue le contrat d'alerte :
//   1. deux runs consécutifs non-`ok` d'une même source → alerte qualifiée ;
//   2. music show à J-1 sans données (details.stale_alerts du dernier run,
//      calculé par le scraper — on le PROMEUT en alerte, pas de ré-implémentation) ;
//   3. source critique sans run `ok` depuis 2 × sa cadence attendue (ou jamais
//      loguée) → alerte — couvre aussi le cron mort et l'échec silencieux de
//      logScrapeRun ; pour les autres, aucune ligne du tout depuis 2 × leur cadence ;
//   4. l'échec du monitor lui-même (lecture scrape_log impossible) est géré par
//      la route (500 → run GitHub Actions rouge → email natif).
// Statut nominal = 'ok' (le code n'écrit JAMAIS 'success' — le commentaire SQL
// de la migration 0017 est périmé sur ce point).
// Anti-spam : aucune dédup — 1 run/jour ⇒ au plus 1 email/jour par problème
// persistant ; une dédup exigerait un état persistant pour rien.

export type ScrapeLogRow = {
  source: string
  status: string
  started_at: string
  details: unknown
}

export type SourceSpec = {
  source: string // valeur écrite dans scrape_log.source
  label: string
  cadenceHours: number // cadence attendue (vercel.json)
  critical: boolean // deux cycles sans réussite → alerte (les autres : deux cycles sans passage)
}

/** Ce que lisent les appelants de `evaluateSourceHealth`. */
const WINDOW_HOURS = 7 * 24

export const MONITORED_SOURCES: readonly SourceSpec[] = [
  { source: 'music_shows', label: 'Programmes des émissions', cadenceHours: 12, critical: true },
  { source: 'kpopofficial', label: 'Sorties (Kpop Official)', cadenceHours: 24, critical: true },
  { source: 'youtube', label: 'Clips YouTube', cadenceHours: 24, critical: true },
  { source: 'wikipedia', label: 'Sorties (Wikipedia)', cadenceHours: 24, critical: false },
  {
    source: 'kpop_wiki_concerts',
    label: 'Concerts (Kpop Wiki)',
    cadenceHours: 24,
    critical: false,
  },
  { source: 'kopis', label: 'Concerts en Corée (KOPIS)', cadenceHours: 24, critical: false },
  {
    source: 'fandom_debuts',
    label: 'Nouveaux groupes (Fandom)',
    cadenceHours: 24,
    critical: false,
  },
  {
    source: 'roster_watch',
    label: 'Membres des nouveaux groupes (Fandom)',
    cadenceHours: 24,
    critical: false,
  },
  {
    source: 'group_status',
    label: 'Séparations, pauses et départs (Kpop Wiki)',
    cadenceHours: 24,
    critical: false,
  },
  {
    source: 'prominence',
    label: 'Artistes au premier plan',
    cadenceHours: 24,
    critical: false,
  },
  {
    source: 'apple_music',
    label: 'Liens d’écoute (Apple Music)',
    cadenceHours: 24,
    critical: false,
  },
  {
    source: 'wiki_discs',
    label: 'Pages Spotify (Kpop Wiki)',
    cadenceHours: 24,
    critical: false,
  },
  {
    source: 'release_pages',
    label: 'Sorties et pages comeback (Kpop Wiki)',
    cadenceHours: 12,
    critical: true,
  },
  { source: 'soloists', label: 'Solistes et sous-unités', cadenceHours: 24, critical: false },
  { source: 'refresh_images', label: 'Images', cadenceHours: 24, critical: false },
  { source: 'notify_comebacks', label: 'Alertes de sortie', cadenceHours: 24, critical: true },
  { source: 'send_digest', label: 'Résumé du jour', cadenceHours: 24, critical: true },
  // Hebdo (lundi) — non critique : un lundi raté se rattrape la semaine
  // suivante, la règle « périmé 2 cycles » ne s'applique qu'aux critiques.
  { source: 'channel_discovery', label: 'Chaînes YouTube', cadenceHours: 168, critical: false },
  // Ajoutés le 2026-08-25 : ils écrivaient dans `scrape_log` depuis le 21/08
  // sans être surveillés. `recover-mvs` a échoué 3 runs planifiés sur 4 — tué
  // à 304 s par son `maxDuration` de 300 — et un run tué n'écrit AUCUNE ligne,
  // donc l'échec était invisible des deux côtés à la fois : pas de ligne en
  // base, pas de source surveillée. Le cron le plus en panne était celui que
  // le monitor ne regardait pas.
  { source: 'recover_mvs', label: 'Clips manquants (Fandom)', cadenceHours: 12, critical: true },
  { source: 'aired_shows', label: 'Épisodes diffusés', cadenceHours: 8, critical: true },
  {
    source: 'discography',
    label: 'Fiches MusicBrainz',
    cadenceHours: 24,
    critical: false,
  },
  {
    source: 'apple_albums',
    label: 'Discographies (Apple Music)',
    cadenceHours: 24,
    critical: false,
  },
  { source: 'backup', label: 'Sauvegarde', cadenceHours: 24, critical: true },
]

export type SourceCheck = {
  source: string
  label: string
  /** Source indispensable sans passage réussi depuis deux fois sa cadence. */
  silent: boolean
  lastRunAt: string | null
  lastStatus: string | null
  lastOkAt: string | null
  alerts: string[]
}

/** `details.stale_alerts` du dernier run music_shows, parse défensif (jsonb). */
function staleAlertsOf(row: ScrapeLogRow | undefined): string[] {
  if (!row || typeof row.details !== 'object' || row.details === null) return []
  const raw = (row.details as Record<string, unknown>).stale_alerts
  if (!Array.isArray(raw)) return []
  return raw.map((a) => (typeof a === 'string' ? a : JSON.stringify(a)))
}

export function evaluateSourceHealth(
  rows: readonly ScrapeLogRow[],
  now: Date,
  specs: readonly SourceSpec[] = MONITORED_SOURCES,
): { checks: SourceCheck[]; alerts: string[] } {
  // Rows par source, du plus récent au plus ancien.
  const bySource = new Map<string, ScrapeLogRow[]>()
  for (const row of rows) {
    const list = bySource.get(row.source) ?? []
    list.push(row)
    bySource.set(row.source, list)
  }
  for (const list of bySource.values()) {
    list.sort((a, b) => b.started_at.localeCompare(a.started_at))
  }

  const checks: SourceCheck[] = []
  for (const spec of specs) {
    const runs = bySource.get(spec.source) ?? []
    const last = runs[0]
    const lastOk = runs.find((r) => r.status === 'ok')
    const alerts: string[] = []

    // Règle 1 — deux runs consécutifs non-ok.
    if (runs.length >= 2 && runs[0].status !== 'ok' && runs[1].status !== 'ok') {
      alerts.push(`${spec.label} : 2 passages de suite en échec`)
    }

    // Règle 2 — music show à J-1 sans données (promue depuis le scraper).
    if (spec.source === 'music_shows') {
      for (const stale of staleAlertsOf(last)) {
        alerts.push(`Programme du lendemain introuvable : ${stale}`)
      }
    }

    // Règle 3 — une source indispensable sans passage réussi depuis deux fois sa cadence : le cron
    // est mort, ou échoue. Les autres peuvent échouer, pas se taire : un passage que Vercel arrête
    // à cinq minutes n'écrit rien, même pas son échec.
    const proof = spec.critical ? lastOk : last
    const hours = proof
      ? Math.round((now.getTime() - Date.parse(proof.started_at)) / 3_600_000)
      : null
    const isOverdue =
      hours === null ? 2 * spec.cadenceHours <= WINDOW_HOURS : hours > 2 * spec.cadenceHours
    if (isOverdue) {
      alerts.push(
        `${spec.label} : aucun passage${spec.critical ? ' réussi' : ''} ${hours === null ? 'en 7 jours' : `depuis ${hours} h`}`,
      )
    }
    const silent = spec.critical && isOverdue

    checks.push({
      source: spec.source,
      label: spec.label,
      silent,
      lastRunAt: last?.started_at ?? null,
      lastStatus: last?.status ?? null,
      lastOkAt: lastOk?.started_at ?? null,
      alerts,
    })
  }

  return { checks, alerts: checks.flatMap((c) => c.alerts) }
}
