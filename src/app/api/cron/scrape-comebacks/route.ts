import { NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/cron/auth'
import { scrapeComebacks } from '@/lib/scrapers/kpopofficial'
import type { GroupRef } from '@/lib/scrapers/comeback-ingest'
import { scrapeWikiConcerts } from '@/lib/scrapers/kpop-wiki/concerts'
import { scrapeWikiReleases } from '@/lib/scrapers/kpop-wiki/releases'
import { scrapeWikipediaReleases } from '@/lib/scrapers/wikipedia-releases'
import { ingestDebuts } from '@/lib/scrapers/debuts/ingest'
import { refreshRecentRosters } from '@/lib/scrapers/debuts/roster-watch'
import { sweepStaleReviewQueues } from '@/lib/debuts/stale'
import { logScrapeRun } from '@/lib/scrapers/scrape-log'
import { createServiceClient, type ServiceClient } from '@/lib/supabase/service'

// Une vingtaine de lectures de wiki s'ajoutent aux sources historiques.
export const maxDuration = 300

type BackupResult = { pagesFetched: number; parsed: number; fetchErrors: string[] }

/** Lance une source de renfort et trace son run. `null` = source pas seedée. */
async function runBackupSource(
  supabase: ServiceClient,
  groups: readonly GroupRef[],
  type: 'kpop_wiki' | 'kpop_wiki_concerts' | 'wikipedia',
  scrape: (
    source: { id: string },
    groups: readonly GroupRef[],
    supabase: ServiceClient,
  ) => Promise<BackupResult>,
): Promise<BackupResult | { error: string } | null> {
  const { data: source } = await supabase
    .from('sources')
    .select('id')
    .eq('type', type)
    .maybeSingle()
  if (!source) return null

  const startedAt = new Date().toISOString()
  try {
    const result = await scrape(source, groups, supabase)
    const status = result.pagesFetched === 0 ? 'error' : result.parsed === 0 ? 'partial' : 'ok'
    await logScrapeRun(supabase, {
      source: type,
      status,
      startedAt,
      errorMsg:
        status === 'error'
          ? result.fetchErrors.join(' ; ')
          : status === 'partial'
            ? 'page fetched but 0 entries parsed — markup change?'
            : null,
      details: { ...result },
    })
    return result
  } catch (err) {
    await logScrapeRun(supabase, {
      source: type,
      status: 'error',
      startedAt,
      errorMsg: String(err),
    })
    return { error: String(err) }
  }
}

// Vercel Cron déclenche en GET et ajoute l'en-tête Authorization: Bearer ${CRON_SECRET}.
export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()

  const { data: groups, error: groupsError } = await supabase
    .from('groups')
    .select('id, slug, name')
  if (groupsError) return NextResponse.json({ error: groupsError.message }, { status: 500 })
  const groupList = groups ?? []

  // --- Source primaire : kpopofficial (porte la majorité du futur) ---
  const { data: kpopSource, error: kpopErr } = await supabase
    .from('sources')
    .select('id')
    .eq('type', 'kpopofficial')
    .maybeSingle()
  if (kpopErr) return NextResponse.json({ error: kpopErr.message }, { status: 500 })
  if (!kpopSource)
    return NextResponse.json({ error: 'kpopofficial source not seeded' }, { status: 500 })

  // P0.3 observabilité : statut explicite + ligne scrape_log par source.
  let primaryStatus: 'ok' | 'partial' | 'error' = 'error'
  let kpopResult: unknown
  const startedKpop = new Date().toISOString()
  try {
    const result = await scrapeComebacks(kpopSource, groupList, supabase)
    kpopResult = result
    primaryStatus = result.pagesFetched === 0 ? 'error' : result.parsed === 0 ? 'partial' : 'ok'
    await logScrapeRun(supabase, {
      source: 'kpopofficial',
      status: primaryStatus,
      startedAt: startedKpop,
      errorMsg:
        primaryStatus === 'error'
          ? `0/${result.pagesTried} pages fetched: ${result.fetchErrors.join(' ; ')}`
          : primaryStatus === 'partial'
            ? 'pages fetched but 0 entries parsed — markup change?'
            : null,
      details: { ...result },
    })
  } catch (err) {
    kpopResult = { error: String(err) }
    await logScrapeRun(supabase, {
      source: 'kpopofficial',
      status: 'error',
      startedAt: startedKpop,
      errorMsg: String(err),
    })
  }

  // --- Renforts : optionnels. Pas seedés → sautés sans bruit ; en échec → tracés
  // dans scrape_log sans invalider le run (la primaire porte le gros).
  const backups = {
    // Avant Wikipedia : plus complet, et à jour des mois à l'avance.
    kpopWiki: await runBackupSource(supabase, groupList, 'kpop_wiki', scrapeWikiReleases),
    concerts: await runBackupSource(supabase, groupList, 'kpop_wiki_concerts', scrapeWikiConcerts),
    wikipedia: await runBackupSource(supabase, groupList, 'wikipedia', scrapeWikipediaReleases),
  }

  // --- Étage 3 : auto-découverte des debuts (R4-I) — optionnel, best-effort.
  // Détecte les nouveaux groupes sur kpop.fandom, auto-crée ceux qui passent
  // le gate (date concrète + notabilité), met le reste en revue /admin/debuts.
  let debutResult: unknown = null
  {
    const startedDebuts = new Date().toISOString()
    try {
      const result = await ingestDebuts(supabase, { youtubeKey: process.env.YOUTUBE_API_KEY })
      debutResult = result
      await logScrapeRun(supabase, {
        source: 'fandom_debuts',
        status: result.blocked ? 'partial' : result.errors.length > 0 ? 'partial' : 'ok',
        startedAt: startedDebuts,
        errorMsg: result.blocked
          ? 'fandom api.php 403 — re-router (GitHub Actions ?) si persistant'
          : result.errors.length > 0
            ? result.errors.slice(0, 3).join(' ; ')
            : null,
        details: { ...result },
      })
    } catch (err) {
      debutResult = { error: String(err) }
      await logScrapeRun(supabase, {
        source: 'fandom_debuts',
        status: 'error',
        startedAt: startedDebuts,
        errorMsg: String(err),
      })
    }
  }

  // --- Étage 4 : roster watch des (pre)debuts récents (round 2026-07-18) —
  // append-only, best-effort. Les reveals de membres post-création (cas
  // OURBIRTHDAY : 3ᵉ membre annoncé après coup) arrivent en base tout seuls.
  let rosterResult: unknown = null
  {
    const startedRoster = new Date().toISOString()
    try {
      const result = await refreshRecentRosters(supabase)
      rosterResult = result
      await logScrapeRun(supabase, {
        source: 'roster_watch',
        status: result.blocked || result.errors.length > 0 ? 'partial' : 'ok',
        startedAt: startedRoster,
        errorMsg: result.blocked
          ? 'fandom api.php 403'
          : result.errors.length > 0
            ? result.errors.slice(0, 3).join(' ; ')
            : null,
        details: { ...result },
      })
    } catch (err) {
      rosterResult = { error: String(err) }
      await logScrapeRun(supabase, {
        source: 'roster_watch',
        status: 'error',
        startedAt: startedRoster,
        errorMsg: String(err),
      })
    }
  }

  // Auto-écart du bruit des files de revue (≥30 j pending, 2026-08-07) —
  // best-effort : le drain quotidien empêche les files de regonfler sans que
  // l'échec du sweep ne touche jamais le run d'ingestion.
  let staleSweep: { dismissed: number; ignored: number; error: string | null } | null = null
  try {
    staleSweep = await sweepStaleReviewQueues(supabase)
  } catch (err) {
    staleSweep = { dismissed: 0, ignored: 0, error: String(err) }
  }

  // Le cron échoue (500, visible dans Vercel Crons) uniquement si la primaire est
  // inexploitable. Les renforts et les debuts sont des filets : leur état vit dans
  // scrape_log.
  if (primaryStatus === 'error') {
    return NextResponse.json({ ok: false, kpopResult, backups, debutResult }, { status: 500 })
  }
  return NextResponse.json({
    ok: true,
    primaryStatus,
    kpopResult,
    backups,
    debutResult,
    rosterResult,
    staleSweep,
  })
}
