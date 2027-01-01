import { NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/cron/auth'
import { refreshProminence } from '@/lib/groups/prominence'
import { loadHomes } from '@/lib/members/homes'
import { scrapeComebacks } from '@/lib/scrapers/kpopofficial'
import type { GroupRef } from '@/lib/scrapers/comeback-ingest'
import { scrapeKopis } from '@/lib/scrapers/kopis/concerts'
import { scrapeWikiConcerts } from '@/lib/scrapers/kpop-wiki/concerts'
import { refreshGroupStatus } from '@/lib/scrapers/kpop-wiki/group-status'
import { scrapeWikiReleases } from '@/lib/scrapers/kpop-wiki/releases'
import { scrapeWikipediaReleases } from '@/lib/scrapers/wikipedia-releases'
import { ingestDebuts } from '@/lib/scrapers/debuts/ingest'
import { rateLineupArtists } from '@/lib/scrapers/debuts/lineup-audience'
import { refreshRecentRosters } from '@/lib/scrapers/debuts/roster-watch'
import { logScrapeRun } from '@/lib/scrapers/scrape-log'
import { createServiceClient, type ServiceClient } from '@/lib/supabase/service'

// Une vingtaine de lectures de wiki s'ajoutent aux sources historiques.
export const maxDuration = 300

type BackupResult = { pagesFetched: number; parsed: number; fetchErrors: string[] }

function statusOf({ pagesFetched, parsed, fetchErrors }: BackupResult) {
  // Rien lu, mais rien en panne : en janvier, la page de l'année n'est pas encore écrite.
  if (pagesFetched === 0) return fetchErrors.length > 0 ? 'error' : 'ok'
  return parsed === 0 ? 'partial' : 'ok'
}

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
    const status = statusOf(result)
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

/** Les concerts en Corée. Après le wiki : ce qu'il connaît déjà n'est pas recopié. */
async function readKopis(supabase: ServiceClient) {
  const startedAt = new Date().toISOString()
  const key = process.env.KOPIS_API_KEY
  try {
    if (!key) throw new Error('KOPIS_API_KEY manque dans Vercel')
    const result = await scrapeKopis(supabase, key)
    const { unread } = result
    await logScrapeRun(supabase, {
      source: 'kopis',
      status: unread.length > 0 ? 'partial' : 'ok',
      startedAt,
      errorMsg: unread.length > 0 ? `fiches sans réponse : ${unread.join(' ; ')}` : null,
      details: { ...result },
    })
    return result
  } catch (e) {
    const errorMsg = e instanceof Error ? e.message : String(e)
    await logScrapeRun(supabase, { source: 'kopis', status: 'error', startedAt, errorMsg })
    return { error: errorMsg }
  }
}

// Vercel Cron déclenche en GET et ajoute l'en-tête Authorization: Bearer ${CRON_SECRET}.
/** Ceux qu'on a vus à la télé sans les connaître : leur audience, ou leur nom latin. */
async function rateLineup(supabase: ServiceClient) {
  const youtubeKey = process.env.YOUTUBE_API_KEY
  if (!youtubeKey) return null
  return rateLineupArtists(supabase, youtubeKey).catch((e: unknown) => ({ errors: [String(e)] }))
}

export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()

  const { data: groups, error: groupsError } = await supabase
    .from('groups')
    .select('id, slug, name, name_aliases, wiki_page, members(stage_name)')
    .is('part_of', null)
  if (groupsError) return NextResponse.json({ error: groupsError.message }, { status: 500 })
  const homes = await loadHomes(supabase)
  const groupList = (groups ?? []).map(({ name_aliases, wiki_page, members, ...g }) => ({
    ...g,
    aliases: name_aliases ?? [],
    wikiPage: wiki_page,
    members: members.map(({ stage_name }) => stage_name),
    homes: homes.get(g.id),
  }))

  // --- Source primaire : kpopofficial (porte la majorité du futur) ---
  const { data: kpopSource, error: kpopErr } = await supabase
    .from('sources')
    .select('id')
    .eq('type', 'kpopofficial')
    .maybeSingle()
  if (kpopErr) return NextResponse.json({ error: kpopErr.message }, { status: 500 })
  if (!kpopSource)
    return NextResponse.json({ error: 'kpopofficial source not seeded' }, { status: 500 })

  // Observabilité : statut explicite + ligne scrape_log par source.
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
    kopis: await readKopis(supabase),
    wikipedia: await runBackupSource(supabase, groupList, 'wikipedia', scrapeWikipediaReleases),
  }

  // --- Étage 3 : auto-découverte des debuts — optionnel, best-effort.
  // Détecte les nouveaux groupes sur kpop.fandom, auto-crée ceux qui passent
  // le gate (date concrète + notabilité), met le reste en revue /admin.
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
        details: { ...result, lineup: await rateLineup(supabase) },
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

  // --- Étage 4 : roster watch des (pre)debuts récents —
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

  // --- Étage 5 : séparations, pauses, arrivées et départs de tous les groupes.
  const startedStatus = new Date().toISOString()
  let statusResult: unknown = null
  try {
    const result = await refreshGroupStatus(supabase)
    statusResult = result
    await logScrapeRun(supabase, {
      source: 'group_status',
      // Moins de la moitié des groupes reconnus : c'est le wiki qui a changé.
      status: result.found * 2 < result.checked ? 'partial' : 'ok',
      startedAt: startedStatus,
      errorMsg:
        result.found * 2 < result.checked
          ? `${result.found} groupes reconnus sur ${result.checked}`
          : null,
      details: { ...result },
    })
  } catch (err) {
    statusResult = { error: String(err) }
    await logScrapeRun(supabase, {
      source: 'group_status',
      status: 'error',
      startedAt: startedStatus,
      errorMsg: String(err),
    })
  }

  // --- Étage 6 : qui a sa place dans les listes générales. Après les fiches
  // rattachées : MISAMO n'est connu que par ses membres.
  const startedProminence = new Date().toISOString()
  try {
    const result = await refreshProminence(supabase)
    await logScrapeRun(supabase, {
      source: 'prominence',
      status: 'ok',
      startedAt: startedProminence,
      details: { ...result },
    })
  } catch (err) {
    await logScrapeRun(supabase, {
      source: 'prominence',
      status: 'error',
      startedAt: startedProminence,
      errorMsg: String(err),
    })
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
    statusResult,
  })
}
