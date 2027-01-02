// Data-health monitor — codifie CHAQUE classe d'erreur data
// déjà rencontrée en check automatique, pour que les régressions remontent
// d'elles-mêmes (admin /admin/robots + résumé quotidien via le cron monitor)
// au lieu d'être re-découvertes par Rudy surface par surface.
//
// Classes couvertes (origine entre parenthèses) :
//   photos membres manquantes (idntt 2026-07-18), objets Storage surdimensionnés
//   (SuA 17 Mo), catalogues MV maigres (UNIS, 41 groupes), lineup unmatched,
//   épisodes non numérotés + numérotation incohérente (Music Bank #1294/#1295),
//   stages manquants après fenêtre (MB 1295 — MONSTA X/Sunmi/TXT), titres
//   placeholder « X debut » (OURBIRTHDAY), groupes pre-debut incomplets,
//   sources muettes, erreurs scrape_log, personnes dupliquées cross-groupe
//   (SuA Dreamcatcher/UAU).
//
// Ajouter un check = écrire une fonction dans le fichier de son domaine, puis
// l'ajouter à la liste CHECKS ci-dessous.
import type { ServiceClient } from '@/lib/supabase/service'
import * as members from './members'
import * as images from './images'
import * as catalogue from './catalogue'
import * as episodes from './episodes'
import * as discs from './discs'
import * as system from './system'
import * as visitor from './visitor'
import {
  loadHealthContext,
  type DataHealthReport,
  type HealthCheck,
  type HealthContext,
} from './context'

export type { DataHealthReport, HealthCheck } from './context'

type Check = (ctx: HealthContext) => HealthCheck[] | Promise<HealthCheck[]>

// Ordre d'affichage dans /admin/robots.
const CHECKS: readonly Check[] = [
  visitor.whatVisitorsFind,
  discs.discographies,
  members.membersWithoutPhoto,
  members.membersWithWrongPhoto,
  members.membersListedTwice,
  members.disputedBirthdays,
  members.disputedDebuts,
  images.doubtfulSpotifyLinks,
  catalogue.linksToAnotherSite,
  images.oversizedPhotos,
  images.deadImageUrls,
  images.cloudinaryDown,
  catalogue.thinMvCatalogs,
  catalogue.vanishedGroups,
  catalogue.rejectedMvTitles,
  episodes.unmatchedLineups,
  episodes.episodeNumbering,
  episodes.unconfirmedLineups,
  episodes.missingStages,
  episodes.stagesOfOthers,
  catalogue.placeholderTitles,
  catalogue.unfoundReleases,
  catalogue.concertsWithoutTickets,
  catalogue.solosUnderGroup,
  catalogue.filedUnderSubUnit,
  members.incompletePredebuts,
  system.staleSources,
  members.solosWithoutSoloist,
  catalogue.misreadAgencies,
  members.soloExtraMembers,
  members.membersWithoutSlug,
  members.memberSortNames,
  members.groupsWithoutMembers,
  members.misplacedPages,
  catalogue.hiddenSoloClips,
  catalogue.unreadDiscographies,
  catalogue.soloistsWithoutWikiPage,
  catalogue.clipsOfNamesakes,
  catalogue.sharedNames,
  catalogue.groupsWithoutFans,
  system.recentScrapeErrors,
  members.duplicatePersons,
  members.linkedStrangers,
  system.heavyRobots,
  system.pushLoopDead,
  system.serverErrors,
  catalogue.groupsWithoutAgency,
]

export async function runDataHealthChecks(supabase: ServiceClient): Promise<DataHealthReport> {
  const ctx = await loadHealthContext(supabase)
  const checks: HealthCheck[] = []
  // Un par un : ce rapport n'est jamais urgent, inutile de charger la base.
  for (const check of CHECKS) checks.push(...(await check(ctx)))
  return { generatedAt: ctx.nowIso, checks }
}

/** Résumé compact pour scrape_log.details (counts par check). */
export function summarizeReport(report: DataHealthReport): Record<string, number> {
  return Object.fromEntries(report.checks.map((c) => [c.id, c.count]))
}
