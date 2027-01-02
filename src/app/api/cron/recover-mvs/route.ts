import { NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/cron/auth'
import { syncDeadClips, unlinkDeadStages } from '@/lib/scrapers/dead-clips'
import { reconcileMvs } from '@/lib/scrapers/mv-reconcile'
import { recoverMvsFromFandom } from '@/lib/scrapers/mv-recovery'
import { QuotaExceededError } from '@/lib/scrapers/youtube'
import { logScrapeRun, type ScrapeStatus } from '@/lib/scrapers/scrape-log'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { createServiceClient } from '@/lib/supabase/service'

export const maxDuration = 300

/**
 * Récupération des MV manquants par la DISCOGRAPHIE fandom (nuit 2026-08-21).
 *
 * La page fandom d'une sortie cite le lien YouTube du clip, quelle que soit la chaîne : celle du
 * groupe, de son label, d'un distributeur. Coût : deux ou trois unités YouTube par artiste, contre
 * 200 pour une recherche.
 *
 * Tous les artistes y passent. Seuls ceux qui avaient cinq clips ou moins étaient lus : IU en
 * avait neuf, sans « Palette » ni « Celebrity », et rien ne le signalait (2026-12-30).
 */
// Butoir de TEMPS plutôt qu'un nombre magique : il s'ajuste tout seul quand la
// latence fandom bouge ou que le pool grossit. Le run s'arrête proprement,
// journalise ce qu'il a fait, et le reste part au run du lendemain — c'est un
// cron de rattrapage, rien n'y est urgent.
const BUDGET_MS = 230_000

export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const apiKey = process.env.YOUTUBE_API_KEY
  if (!apiKey) return NextResponse.json({ error: 'YOUTUBE_API_KEY not set' }, { status: 500 })

  const supabase = createServiceClient()
  const startedAt = new Date().toISOString()

  const artists = await fetchAllRows((from, to) =>
    supabase
      .from('groups')
      .select('id, slug, mv_recovery_checked_at, events(type, hidden)')
      .is('part_of', null)
      .order('id')
      .range(from, to),
  )
  const targets = artists.map(({ id, slug, mv_recovery_checked_at, events }) => ({
    id,
    slug,
    n: events.filter((e) => e.type === 'mv' && !e.hidden).length,
    checkedAt: mv_recovery_checked_at,
  }))

  // Jamais lus d'abord, puis les plus anciennement lus ; à égalité, celui qui a le moins de clips :
  // une page vide se voit plus. Ce qui ne tient pas dans le temps passe la nuit suivante.
  targets.sort(
    (a, b) =>
      (a.checkedAt === null
        ? b.checkedAt === null
          ? 0
          : -1
        : b.checkedAt === null
          ? 1
          : a.checkedAt.localeCompare(b.checkedAt)) || a.n - b.n,
  )

  // D'abord les clips retirés de YouTube : en masquer un peut révéler un trou.
  let dead: (Awaited<ReturnType<typeof syncDeadClips>> & { stages: string[] }) | { error: string }
  try {
    const clips = await syncDeadClips(supabase, apiKey)
    const stages = await unlinkDeadStages(supabase, apiKey)
    dead = {
      ...clips,
      stages: stages.gone,
      blocked: clips.blocked + stages.blocked,
      units: clips.units + stages.units,
    }
  } catch (e) {
    dead = { error: String(e).slice(0, 200) }
  }

  const deadline = Date.now() + BUDGET_MS
  let inserted = 0
  let units = 0
  let truncatedByTime = false
  let handled = 0
  let quotaExhausted = false
  const gains: Record<string, number> = {}
  const reasons: Record<string, number> = {}
  const refused: string[] = []
  const redated: string[] = []
  const checkedIds: string[] = []

  for (const t of targets) {
    if (Date.now() > deadline) {
      truncatedByTime = true
      break
    }
    handled++
    try {
      const res = await recoverMvsFromFandom(supabase, t.id, apiKey)
      inserted += res.inserted
      units += res.units
      refused.push(...res.refused.map((title) => `${t.slug} — ${title}`))
      redated.push(...res.redated.map((clip) => `${t.slug} — ${clip}`))
      if (res.inserted > 0) gains[t.slug] = res.inserted
      else if (res.reason) reasons[res.reason] = (reasons[res.reason] ?? 0) + 1
    } catch (e) {
      if (e instanceof QuotaExceededError) {
        // Quota épuisé : on n'a RIEN demandé à fandom pour ce groupe, donc on
        // ne le marque pas — il doit rester en tête, pas repartir en fin de file.
        quotaExhausted = true
        break
      }
      reasons[String(e).slice(0, 80)] = (reasons[String(e).slice(0, 80)] ?? 0) + 1
    }
    // Marqué à CHAQUE tentative, succès ou échec : c'est l'horodatage qui fait
    // tourner la file. Ne marquer que les succès ramènerait indéfiniment en
    // tête les groupes qui échouent : 95 groupes ont déjà bloqué une file ainsi.
    checkedIds.push(t.id)
  }
  if (checkedIds.length > 0) {
    const { error } = await supabase
      .from('groups')
      .update({ mv_recovery_checked_at: new Date().toISOString() })
      .in('id', checkedIds)
    if (error) console.error(`recover-mvs: horodatage échoué — ${error.message}`)
  }

  // Le même clip chez l'artiste et chez son label, un remix : rangés tout de suite, et pas au
  // passage YouTube de 19 h.
  const reconciled =
    inserted > 0 || redated.length > 0
      ? await reconcileMvs(supabase).catch((e: unknown) => {
          console.error(String(e))
          return null
        })
      : 0

  // Une troncature par le temps n'est PAS un échec : le pool est traité en
  // plusieurs jours. Seul le quota épuisé mérite `partial`.
  const deadError = 'error' in dead ? dead.error : null
  const status: ScrapeStatus = quotaExhausted || deadError ? 'partial' : 'ok'
  await logScrapeRun(supabase, {
    source: 'recover_mvs',
    status,
    startedAt,
    errorMsg: quotaExhausted ? 'quota YouTube épuisé — run tronqué' : deadError,
    details: {
      dead,
      scanned: handled,
      truncatedByTime,
      remaining: targets.length - handled,
      inserted,
      reconciled,
      units,
      groupsImproved: Object.keys(gains).length,
      gains,
      reasons,
      // Des clips à lui, d'après le wiki, que nos contrôles ont écartés.
      refused: refused.slice(0, 200),
      redated: redated.slice(0, 300),
    },
  })

  return NextResponse.json({
    dead,
    scanned: handled,
    truncatedByTime,
    inserted,
    units,
    gains,
    reasons,
  })
}
