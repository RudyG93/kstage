// Music shows : numérotation, trous, lineups et stages.
import { matchesGroup, namesSoloist } from '@/lib/scrapers/group-match'
import { SHOW_DESCRIPTORS } from '@/lib/scrapers/music-shows/types'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { kstDayKey } from '@/lib/events/date'
import { SAMPLE_MAX, type HealthCheck, type HealthContext } from './context'

// La fenêtre d'enrichissement stage-links s'arrête à air+4j : au-delà, un stage
// manquant ne se remplira plus tout seul (backfill requis).
const STAGE_WINDOW_DAYS = 4

export type EpisodeRow = {
  show_title: string
  kst_day: string
  episode_number: number | null
  best_of?: boolean
}

/**
 * Incohérences de numérotation par show : entre deux épisodes NUMÉROTÉS
 * consécutifs A < B, chaque épisode en base strictement entre eux a dû
 * incrémenter le numéro — delta attendu = (épisodes entre) + 1. Un delta
 * différent = un des numéros parsés est faux OU il nous manque des épisodes ;
 * dans les deux cas c'est à vérifier contre une source autoritaire, jamais à
 * deviner (cas réel : MB #1294 au 2026-06-05 et #1295 au 2026-07-17 avec
 * 5 épisodes entre les deux).
 */
export function findNumberingConflicts(episodes: readonly EpisodeRow[]): string[] {
  const byShow = new Map<string, EpisodeRow[]>()
  for (const e of episodes) {
    const list = byShow.get(e.show_title) ?? []
    list.push(e)
    byShow.set(e.show_title, list)
  }
  const conflicts: string[] = []
  for (const [show, list] of byShow) {
    const sorted = [...list].sort((a, b) => a.kst_day.localeCompare(b.kst_day))
    const numbered = sorted.filter((e) => e.episode_number != null)
    for (let i = 1; i < numbered.length; i++) {
      const a = numbered[i - 1]
      const b = numbered[i]
      const between = sorted.filter((e) => e.kst_day > a.kst_day && e.kst_day < b.kst_day).length
      const expected = between + 1
      const actual = (b.episode_number ?? 0) - (a.episode_number ?? 0)
      // delta SUPÉRIEUR à l'attendu = des épisodes nous manquent entre les deux
      // — c'est le sujet de `findMissingEpisodes`, qui le dit avec les dates
      // précises. Ne restent ici que les vraies CONTRADICTIONS : même numéro
      // deux semaines de suite, régression chronologique, ou saut trop court.
      // Les mélanger rendait le bloc illisible (11 lignes affichées dont 9
      // n'étaient que des trous de collecte, capture Rudy du 2026-08-21).
      if (actual <= 0) {
        conflicts.push(
          `${show}: #${a.episode_number} (${a.kst_day}) → #${b.episode_number} (${b.kst_day}) — numéro identique ou en recul`,
        )
      } else if (actual < expected) {
        conflicts.push(
          `${show}: #${a.episode_number} (${a.kst_day}) → #${b.episode_number} (${b.kst_day}) — delta ${actual} pour ${between} épisodes entre (attendu ${expected})`,
        )
      }
    }
  }
  return conflicts
}

export type SlotSpec = { showTitle: string; weekday: number }

/**
 * Épisodes RÉELLEMENT diffusés qui manquent en base, arbitrés par la
 * NUMÉROTATION et non par le calendrier.
 *
 * Un simple « pas d'épisode ce mardi » ne prouve rien : les chaînes coréennes
 * déprogramment (결방) régulièrement. Mesuré le 2026-08-21, la version
 * calendaire signalait 9 trous dont 8 FAUX — Inkigayo #1317 (28/06) est suivi
 * de #1318 (12/07) : numéros consécutifs à 14 jours d'écart, donc le 05/07
 * n'a jamais existé. Idem Music Bank #1296 → #1297 sur 21 jours (Coupe du
 * monde). Seul M Countdown #936 (09/07) → #938 (23/07) laisse un vrai trou :
 * l'épisode #937 a bien été diffusé et nous manque.
 *
 * On ne signale donc QUE les créneaux situés dans un saut de numérotation. Hors
 * de la plage numérotée on ne conclut rien (l'alerte J-1 du cron couvre le
 * bord droit).
 */
export function findMissingEpisodes(
  episodes: readonly EpisodeRow[],
  preempted: ReadonlySet<string>,
  slots: readonly SlotSpec[],
  sinceDay: string,
  untilDay: string,
): string[] {
  const out: string[] = []
  for (const slot of slots) {
    const rows = episodes
      .filter((e) => e.show_title === slot.showTitle)
      .sort((a, b) => a.kst_day.localeCompare(b.kst_day))
    const numbered = rows.filter((e) => e.episode_number != null)
    for (let i = 1; i < numbered.length; i++) {
      const a = numbered[i - 1]
      const b = numbered[i]
      const between = rows.filter((e) => e.kst_day > a.kst_day && e.kst_day < b.kst_day)
      const holes = (b.episode_number ?? 0) - (a.episode_number ?? 0) - 1 - between.length
      if (holes <= 0) continue
      const known = new Set(rows.map((e) => e.kst_day))
      for (
        let t = Date.parse(`${a.kst_day}T00:00:00Z`) + 86_400_000;
        t < Date.parse(`${b.kst_day}T00:00:00Z`);
        t += 86_400_000
      ) {
        const d = new Date(t)
        if (d.getUTCDay() !== slot.weekday) continue
        const day = d.toISOString().slice(0, 10)
        if (day < sinceDay || day > untilDay) continue
        if (known.has(day) || preempted.has(`${slot.showTitle}|${day}`)) continue
        out.push(`${slot.showTitle} — ${day} (entre #${a.episode_number} et #${b.episode_number})`)
      }
    }
  }
  return out.sort((x, y) => y.localeCompare(x))
}

// Lineup unmatched en attente.
export async function unmatchedLineups({ supabase }: HealthContext): Promise<HealthCheck[]> {
  const { data, count } = await supabase
    .from('lineup_unmatched')
    .select('display_name, occurrences, shows', { count: 'exact' })
    .eq('status', 'pending')
    .order('occurrences', { ascending: false })
    .limit(SAMPLE_MAX)
  return [
    {
      id: 'lineup_unmatched_pending',
      label: 'Artistes d’émissions inconnus du site',
      severity: 'info',
      count: count ?? 0,
      sample: (data ?? []).map(
        (r) => `${r.display_name} — ×${r.occurrences} (${(r.shows ?? []).join(', ')})`,
      ),
    },
  ]
}

// Épisodes : non numérotés (passés/imminents) + conflits de numérotation.
export async function episodeNumbering({
  supabase,
  now,
  today,
}: HealthContext): Promise<HealthCheck[]> {
  const checks: HealthCheck[] = []
  const { data: episodes } = await supabase
    .from('show_episodes')
    .select('show_title, kst_day, episode_number, best_of')
  const rows = (episodes ?? []) as EpisodeRow[]
  const unnumbered = rows
    .filter((e) => e.episode_number == null && e.kst_day <= today)
    .sort((a, b) => a.kst_day.localeCompare(b.kst_day))
  checks.push({
    id: 'episodes_unnumbered',
    label: 'Épisodes diffusés sans numéro',
    severity: 'warn',
    count: unnumbered.length,
    sample: unnumbered.slice(0, SAMPLE_MAX).map((e) => `${e.show_title} — ${e.kst_day}`),
  })
  const conflicts = findNumberingConflicts(rows)
  checks.push({
    id: 'episode_numbering_conflicts',
    label: 'Épisodes au numéro contradictoire',
    severity: 'warn',
    count: conflicts.length,
    sample: conflicts.slice(0, SAMPLE_MAX),
  })

  // Régularité : une semaine sans épisode, hors préemption officielle.
  const { data: preemptions } = await supabase
    .from('show_preemptions')
    .select('show_title, kst_day')
  const offAir = new Set((preemptions ?? []).map((p) => `${p.show_title}|${p.kst_day}`))
  const since = new Date(now.getTime() - 91 * 86_400_000).toISOString().slice(0, 10)
  const missing = findMissingEpisodes(
    rows,
    offAir,
    // Seuls les shows RÉELLEMENT hebdomadaires : The Show ne diffuse plus
    // toutes les semaines (cf. ShowDescriptor.weekly).
    SHOW_DESCRIPTORS.filter((d) => d.weekly).map((d) => ({
      showTitle: d.displayName,
      weekday: d.slot.weekday,
    })),
    since,
    today,
  )
  // Jours KST qui portent au moins un passage. Pagination explicite : plus
  // de 700 rows music_show sur 13 semaines, et PostgREST plafonne à 1 000.
  const eventDays = new Set<string>()
  for (let from = 0; ; from += 1000) {
    const { data: page } = await supabase
      .from('events')
      .select('title, start_at')
      .eq('type', 'music_show')
      // Un épisode dont tous les passages sont masqués est vide côté user.
      .eq('hidden', false)
      .range(from, from + 999)
    if (!page || page.length === 0) break
    for (const e of page) {
      const kst = new Date(Date.parse(e.start_at) + 9 * 3600_000).toISOString().slice(0, 10)
      eventDays.add(`${e.title}|${kst}`)
    }
    if (page.length < 1000) break
  }

  // Épisode en base auquel aucun passage n'est rattaché : une row fantôme
  // (The Show 18/08 portait #397, déjà attribué au 11/08 par l'autorité) —
  // elle produit une page /show vide et fausse la numérotation. Un best of n'a
  // pas de passage, et Music Bank désigne son vainqueur même sans émission.
  const empty = rows.filter((e) => {
    const key = `${e.show_title}|${e.kst_day}`
    return e.kst_day <= today && !e.best_of && !offAir.has(key) && !eventDays.has(key)
  })
  checks.push({
    id: 'empty_episodes',
    label: 'Épisodes sans aucun passage',
    severity: 'warn',
    count: empty.length,
    sample: empty.slice(0, SAMPLE_MAX).map((e) => `${e.show_title} — ${e.kst_day}`),
  })

  checks.push({
    id: 'episodes_missing',
    label: 'Épisodes diffusés absents du site',
    severity: 'warn',
    count: missing.length,
    sample: missing.slice(0, SAMPLE_MAX),
  })
  return checks
}

// Passages annoncés qu'aucune vidéo du diffuseur ne confirme. Lu sur la
// colonne `lineup_state` (migration 0075) et non plus dans le `details` du
// dernier run : un état PERSISTANT, pas le résidu d'une exécution. Avant, le
// compteur repartait de zéro dès qu'un run couvrait une fenêtre différente,
// et il ne comptait que ce que le DERNIER run avait vu.
//
// Deux causes possibles (lineup prévisionnel non réalisé, ou alias manquant) :
// revue humaine, jamais de purge automatique — l'information est conservée.
export async function unconfirmedLineups({ supabase }: HealthContext): Promise<HealthCheck[]> {
  const { data: rows } = await supabase
    .from('events')
    .select('title, start_at, groups!inner(name)')
    .eq('type', 'music_show')
    .eq('hidden', false)
    .eq('lineup_state', 'unconfirmed')
    .order('start_at', { ascending: false })
    .range(0, 999)
  const unconfirmed = (rows ?? []).map(
    (e) =>
      `${e.title} ${kstDayKey(e.start_at)} — ${(e.groups as unknown as { name: string } | null)?.name ?? '?'}`,
  )
  return [
    {
      id: 'episodes_unconfirmed_lineup',
      label: 'Passages annoncés, jamais retrouvés en vidéo',
      severity: 'warn',
      count: unconfirmed.length,
      sample: unconfirmed.slice(0, SAMPLE_MAX),
    },
  ]
}

// Stages manquants après fermeture de la fenêtre d'enrichissement.
export async function missingStages({ supabase, now }: HealthContext): Promise<HealthCheck[]> {
  // Paginé : PostgREST plafonne DUR à 1 000 lignes et tronque en SILENCE.
  // 745 `music_show` passés au 2026-08-25, +57/semaine — le mur tombe vers
  // fin septembre 2026. Passé ce seuil, le check se met à SOUS-compter sans
  // rien signaler : les épisodes les plus anciens sortent de la lecture, et
  // l'indicateur baisse alors que la dette monte. C'est le pire cas d'un
  // compteur de santé, et c'est justement l'un des rares qui bouge vraiment.
  const shows = await fetchAllRows<{
    title: string
    start_at: string
    stage_url: string | null
  }>((from, to) =>
    supabase
      .from('events')
      .select('title, start_at, stage_url')
      .eq('type', 'music_show')
      .eq('hidden', false)
      .lt('start_at', new Date(now.getTime() - STAGE_WINDOW_DAYS * 86_400_000).toISOString())
      .order('start_at', { ascending: false })
      .range(from, to),
  )
  const byEpisode = new Map<string, { total: number; withStage: number }>()
  for (const e of shows) {
    const key = `${e.title} ${e.start_at.slice(0, 10)}`
    const cur = byEpisode.get(key) ?? { total: 0, withStage: 0 }
    cur.total++
    if (e.stage_url) cur.withStage++
    byEpisode.set(key, cur)
  }
  const incomplete = [...byEpisode.entries()]
    .filter(([, v]) => v.withStage < v.total)
    .sort((a, b) => b[0].localeCompare(a[0]))
  return [
    {
      id: 'episodes_missing_stages',
      label: 'Épisodes où il manque des vidéos',
      severity: 'warn',
      count: incomplete.length,
      sample: incomplete
        .slice(0, SAMPLE_MAX)
        .map(([k, v]) => `${k} — ${v.withStage}/${v.total} stages`),
    },
  ]
}

/**
 * La vidéo d'un passage nomme quelqu'un d'autre. « JANG MINHO » passait pour Minho, « PARK WOO
 * JIN » pour Jin, « Blue Crush » pour Crush : 26 passages inventés (2026-12-30).
 */
export async function stagesOfOthers({ supabase }: HealthContext): Promise<HealthCheck[]> {
  const stages = await fetchAllRows((from, to) =>
    supabase
      .from('events')
      .select('title, start_at, stage_title, groups!inner(name, name_aliases, is_solo)')
      .eq('type', 'music_show')
      .eq('hidden', false)
      .not('stage_title', 'is', null)
      .order('id')
      .range(from, to),
  )
  const wrong = stages.filter(({ stage_title, groups }) => isOfSomeoneElse(stage_title!, groups))
  return [
    {
      id: 'stages_of_others',
      label: 'Passages dont la vidéo nomme quelqu’un d’autre',
      severity: 'warn',
      count: wrong.length,
      sample: wrong
        .slice(0, SAMPLE_MAX)
        .map((e) => `${e.groups.name}, ${e.title} ${e.start_at.slice(0, 10)} : ${e.stage_title}`),
    },
  ]
}

export function isOfSomeoneElse(
  stageTitle: string,
  artist: { name: string; name_aliases: string[] | null; is_solo: boolean },
): boolean {
  const aliases = artist.name_aliases ?? []
  return artist.is_solo
    ? !namesSoloist(stageTitle, [artist.name, ...aliases])
    : !matchesGroup(stageTitle, artist.name, aliases)
}
