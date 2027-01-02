// Catalogue : MV manquants ou suspects, titres provisoires, agences.
import { getToursWithoutTickets } from '@/lib/admin/tickets'
import { activityStatus } from '@/lib/groups/activity'
import { kstDayKey } from '@/lib/events/date'
import { creditOf, singerOf } from '@/lib/events/listen'
import { isClumsySongName } from '@/lib/events/song-title'
import { displaySongTitle } from '@/lib/events/title'
import { isOfficialMvTitle } from '@/lib/scrapers/is-official-mv'
import { isBesideTheClip } from '@/lib/scrapers/youtube'
import { isPlaceholderRelease } from '@/lib/scrapers/comeback-ingest'
import { bearsName, isNamesake, normalize } from '@/lib/scrapers/group-match'
import { LINK_KEYS, siteOf } from '@/lib/scrapers/musicbrainz'
import { loadFans } from '@/lib/sources/popularity'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { SAMPLE_MAX, type HealthCheck, type HealthContext } from './context'

// Catalogue MV « maigre » : sous ce seuil, une page groupe paraît vide.
const THIN_MV_THRESHOLD = 5

// Catalogues MV maigres (groupes actifs non dissous, ≤ THIN_MV_THRESHOLD).
// Les débuts < 90 j sont SÉPARÉS (info) : leur catalogue fin est légitime —
// mélangés, le compteur montait mécaniquement à chaque vague de debuts et
// masquait le vrai retard (16/109 étaient des rookies).
export function thinMvCatalogs({ now, groups, mvRows }: HealthContext): HealthCheck[] {
  const checks: HealthCheck[] = []
  const countByGroup = new Map<string, number>()
  for (const r of mvRows) {
    if (r.group_id && r.type === 'mv')
      countByGroup.set(r.group_id, (countByGroup.get(r.group_id) ?? 0) + 1)
  }
  const recentDebutCutoff = new Date(now.getTime() - 90 * 86_400_000).toISOString().slice(0, 10)
  // Les groupes DORMANTS (aucune sortie depuis > 24 mois) sortent du compteur
  // « catalogue maigre » (2026-08-21) : un artiste en pause depuis trois ans
  // avec 2 MV n'est pas un défaut de scraping, c'est son catalogue réel. Les
  // y compter gonflait l'alerte et noyait les vrais retards.
  const lastReleaseByGroup = new Map<string, string>()
  for (const r of mvRows) {
    if (!r.group_id) continue
    const cur = lastReleaseByGroup.get(r.group_id)
    if (!cur || r.start_at > cur) lastReleaseByGroup.set(r.group_id, r.start_at)
  }
  const isDormant = (id: string) =>
    activityStatus(lastReleaseByGroup.get(id), now.getTime()) === 'dormant'

  const allThin = groups
    // Les clips d'une telle sous-unité sont comptés chez son groupe.
    .filter((g) => !g.disbanded_on && !g.part_of && !isDormant(g.id))
    .map((g) => ({ g, n: countByGroup.get(g.id) ?? 0 }))
    .filter(({ n }) => n <= THIN_MV_THRESHOLD)
    .sort((a, b) => a.n - b.n)
  const rookies = allThin.filter(({ g }) => g.debut_date && g.debut_date >= recentDebutCutoff)
  const thin = allThin.filter(({ g }) => !(g.debut_date && g.debut_date >= recentDebutCutoff))
  // Un rookie à catalogue fin est normal ; un groupe DÉJÀ DÉBUTÉ à ZÉRO MV
  // ne l'est pas (retour Rudy 2026-08-21 : « un groupe qui a fait ses débuts
  // a au moins un MV » — vrai, cas OURBIRTHDAY dont le MV vivait sur la
  // chaîne JYP). Les pre-debut (date future) restent hors compte.
  const today = now.toISOString().slice(0, 10)
  const debutedNoMv = rookies.filter(({ g, n }) => n === 0 && g.debut_date && g.debut_date <= today)
  const stillBuilding = rookies.filter((r) => !debutedNoMv.includes(r))
  checks.push({
    id: 'debuted_without_mv',
    label: 'Groupes déjà débutés sans aucun clip',
    severity: 'warn',
    count: debutedNoMv.length,
    sample: debutedNoMv
      .slice(0, SAMPLE_MAX)
      .map(({ g }) => `${g.name} (${g.slug}) — debut ${g.debut_date}`),
  })
  checks.push({
    id: 'thin_rookies',
    label: 'Groupes de moins de 90 jours avec peu de clips',
    severity: 'info',
    count: stillBuilding.length,
    sample: stillBuilding.slice(0, SAMPLE_MAX).map(({ g, n }) => `${g.name} (${g.slug}) — ${n} MV`),
  })
  checks.push({
    id: 'thin_mv_catalogs',
    label: `Groupes avec peu de clips (${THIN_MV_THRESHOLD} ou moins)`,
    severity: 'warn',
    count: thin.length,
    sample: thin.slice(0, SAMPLE_MAX).map(({ g, n }) => `${g.name} (${g.slug}) — ${n} MV`),
  })
  return checks
}

// Plus un seul clip : YouTube les a tous perdus. C'est presque toujours une
// séparation, chaîne comprise. VVS s'est séparé le 2026-10-10 et le site le
// montrait encore en activité le 25 décembre.
export async function vanishedGroups({
  supabase,
  groups,
  mvRows,
}: HealthContext): Promise<HealthCheck[]> {
  const gone = await fetchAllRows((from, to) =>
    supabase
      .from('events')
      .select('group_id')
      .eq('hidden', true)
      .not('video_gone_at', 'is', null)
      .order('id')
      .range(from, to),
  )
  const lost = new Set(gone.map((row) => row.group_id))
  const kept = new Set(mvRows.filter((row) => row.type === 'mv').map((row) => row.group_id))
  const vanished = groups.filter((g) => !g.disbanded_on && lost.has(g.id) && !kept.has(g.id))
  return [
    {
      id: 'vanished_groups',
      label: 'Groupes dont tous les clips ont disparu',
      severity: 'warn',
      count: vanished.length,
      sample: vanished.slice(0, SAMPLE_MAX).map((g) => `${g.name} (${g.slug}) — séparé ?`),
    },
  ]
}

// MV publiés dont le TITRE ne passe plus le filtre courant.
//
// Le gate ne s'applique qu'à l'ingestion : tout ce qui est entré sous une
// version antérieure y reste. C'est ainsi que « [Beh!nd Un!corn] … MV
// shooting » s'affichait comme un clip (retour Rudy 2026-08-21) — le « i »
// de Behind est un « ! », la règle ne le voyait pas. Ce check rend visible
// le résidu à chaque renforcement du filtre, au lieu d'attendre qu'un
// utilisateur tombe dessus.
export async function rejectedMvTitles({ supabase }: HealthContext): Promise<HealthCheck[]> {
  const suspects: string[] = []
  const clumsy: string[] = []
  const clips = await fetchAllRows((from, to) =>
    supabase
      .from('events')
      .select('title, groups!inner(name)')
      .eq('type', 'mv')
      .eq('hidden', false)
      .order('id')
      .range(from, to),
  )
  for (const { title, groups } of clips) {
    const check = isOfficialMvTitle(title)
    // Sans « MV » dans le titre, il vient du wiki, qui l'appelle ainsi.
    if (check.official || !isBesideTheClip(title)) {
      const name = displaySongTitle(title, groups.name)
      if (isClumsySongName(name)) clumsy.push(`${groups.name} — ${name.slice(0, 90)}`)
      continue
    }
    suspects.push(`${groups.name} — ${check.reason} — ${title.slice(0, 70)}`)
  }
  return [
    {
      id: 'mv_title_rejected',
      label: `Clips affichés que le filtre actuel refuserait (${clips.length} relus)`,
      severity: 'warn',
      count: suspects.length,
      sample: suspects.slice(0, SAMPLE_MAX),
    },
    {
      id: 'clumsy_song_names',
      label: 'Clips au nom encore mal découpé',
      severity: 'info',
      count: clumsy.length,
      sample: clumsy.slice(0, SAMPLE_MAX),
    },
  ]
}

// Titres placeholder « X debut » proches de leur date (fenêtre ±30 j) :
// le vrai nom du single est probablement annoncé, l'upgrade n'a pas suivi.
export async function placeholderTitles({ supabase, now }: HealthContext): Promise<HealthCheck[]> {
  const since = new Date(now.getTime() - 30 * 86_400_000).toISOString()
  const until = new Date(now.getTime() + 30 * 86_400_000).toISOString()
  const { data: releases } = await supabase
    .from('events')
    .select('title, start_at, groups!inner(name), sources(type)')
    .eq('type', 'release')
    .eq('hidden', false)
    .gte('start_at', since)
    .lte('start_at', until)
  // Deux formes de placeholder : « {groupe} debut » (ingest debuts) ET le
  // descripteur de format de kpopofficial, « NCT 127 7th Full Album (2026) »,
  // qui attend que le label revele le nom (retour Rudy 2026-08-22).
  // « Winter Special Album », de NMIXX, est un vrai nom : le wiki donne le sien.
  const placeholders = (releases ?? []).filter(
    (e) => e.sources?.type !== 'kpop_wiki' && isPlaceholderRelease(e.title, e.groups.name),
  )
  return [
    {
      id: 'placeholder_titles',
      label: 'Sorties sans leur vrai titre',
      severity: 'warn',
      count: placeholders.length,
      sample: placeholders
        .slice(0, SAMPLE_MAX)
        .map((e) => `${e.title} — ${e.start_at.slice(0, 10)}`),
    },
  ]
}

/**
 * À un mois d'un concert, la vente est ouverte : sans lien, c'est qu'on ne l'a pas cherché. Une
 * centaine de dates ajoutées à la main le 26 décembre 2026 sont restées ainsi une semaine.
 */
export async function concertsWithoutTickets({
  supabase,
  now,
}: HealthContext): Promise<HealthCheck[]> {
  const tours = await getToursWithoutTickets({ supabase, now: now.getTime(), aheadDays: 30 })
  return [
    {
      id: 'concerts_without_tickets',
      label: 'Concerts dans le mois, sans billets',
      severity: 'warn',
      count: tours.reduce((total, tour) => total + tour.eventIds.length, 0),
      sample: tours
        .slice(0, SAMPLE_MAX)
        .map((t) => `${t.name} : ${t.cities.join(', ')}, ${kstDayKey(t.firstDate)}`),
    },
  ]
}

/**
 * Une sortie passée, sans disque chez Apple Music ni clip dans la semaine, n'a sans
 * doute pas eu lieu à cette date : UNCHILD, annoncé le 2 septembre puis le 24, est
 * sorti le 5 novembre, et le site montrait les trois (2026-12-25).
 *
 * Celles de Kpop Wiki n'en sont pas : il corrige sa date, et on la suit.
 */
export async function unfoundReleases({
  supabase,
  now,
  mvRows,
}: HealthContext): Promise<HealthCheck[]> {
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString()
  const { data, error } = await supabase
    .from('events')
    .select('group_id, title, start_at, groups!inner(name), sources(type)')
    .eq('type', 'release')
    .eq('hidden', false)
    .is('apple_music_id', null)
    .is('apple_music_world_id', null)
    .not('title', 'ilike', '% debut')
    .gte('start_at', ago(60))
    .lte('start_at', ago(7))
  if (error) throw new Error(`sorties introuvables : ${error.message}`)
  const clips = Map.groupBy(
    mvRows.filter(({ type }) => type === 'mv'),
    ({ group_id }) => group_id,
  )
  const lost = data.filter(({ group_id, start_at, sources }) => {
    if (sources?.type === 'kpop_wiki') return false
    const day = Date.parse(start_at)
    return !clips
      .get(group_id)
      ?.some((clip) => Math.abs(Date.parse(clip.start_at) - day) <= 4 * 86_400_000)
  })
  return [
    {
      id: 'unfound_releases',
      label: 'Sorties passées sans disque ni clip',
      severity: 'warn',
      count: lost.length,
      sample: lost
        .slice(0, SAMPLE_MAX)
        .map((e) => `${e.groups.name} : ${e.title} — ${e.start_at.slice(0, 10)}`),
    },
  ]
}

/**
 * Le disque d'un membre qui a sa propre page, rangé chez son groupe : « Summer, I » d'Eunji
 * était aussi chez Apink, et le calendrier le montrait deux fois (2026-12-30).
 */
export async function solosUnderGroup({ supabase, now }: HealthContext): Promise<HealthCheck[]> {
  const since = new Date(now.getTime() - 365 * 86_400_000).toISOString()
  const releases = await fetchAllRows((from, to) =>
    supabase
      .from('events')
      .select('group_id, title, start_at, groups!inner(name, artist_slug)')
      .eq('type', 'release')
      .eq('hidden', false)
      .gte('start_at', since)
      .order('id')
      .range(from, to),
  )
  // Le disque d'une sous-unité, lui, est à sa place chez son groupe.
  const artists = await fetchAllRows((from, to) =>
    supabase
      .from('groups')
      .select('id, name, name_aliases')
      .is('part_of', null)
      .order('id')
      .range(from, to),
  )
  const misfiled = misfiledSolos(releases, artists)
  return [
    {
      id: 'solos_under_group',
      label: 'Disques en solo rangés chez le groupe',
      severity: 'warn',
      count: misfiled.length,
      sample: misfiled.slice(0, SAMPLE_MAX),
    },
  ]
}

/**
 * Tout ce que sort une sous-unité est rangé chez son groupe. « Aura debut » était chez Aura, et
 * tripleS avait déjà « Dream Drip » : deux sorties pour un disque (2027-01-02).
 */
export async function filedUnderSubUnit(ctx: HealthContext): Promise<HealthCheck[]> {
  const units = new Map(
    ctx.groups.flatMap(({ id, name, part_of }) => (part_of ? [[id, name]] : [])),
  )
  const { data, error } = await ctx.supabase
    .from('events')
    .select('group_id, title')
    .eq('hidden', false)
    .in('group_id', [...units.keys()])
  if (error) throw new Error(`dates des sous-unités : ${error.message}`)
  return [
    {
      id: 'filed_under_sub_unit',
      label: 'Dates rangées sous une sous-unité, et pas chez son groupe',
      severity: 'warn',
      count: data.length,
      sample: data
        .slice(0, SAMPLE_MAX)
        .map(({ group_id, title }) => `${units.get(group_id)} : ${title}`),
    },
  ]
}

type Named = { name: string; name_aliases: string[] | null }
type Filed = {
  group_id: string
  title: string
  start_at: string
  groups: { name: string; artist_slug: string | null }
}

/** « JEONG EUNJI » et « Eunji ». */
const isSamePerson = (a: string, b: string) =>
  normalize(a).includes(normalize(b)) || normalize(b).includes(normalize(a))

export function misfiledSolos(releases: readonly Filed[], artists: readonly Named[]): string[] {
  const albumOf = (r: Filed) =>
    normalize(creditOf({ title: r.title, groupName: r.groups.name }).album)
  return releases.flatMap((r) => {
    const singer = singerOf(r.title, r.groups)
    if (!singer?.isMember) return []
    const hasPage = artists.some((a) => bearsName([a.name, ...(a.name_aliases ?? [])], singer.name))
    const twin = releases.find(
      (other) =>
        other.group_id !== r.group_id &&
        // « In Trouble » est bien à Jongho, d'ATEEZ, et à Suho : ils la chantent ensemble.
        isSamePerson(singer.name, other.groups.name) &&
        kstDayKey(other.start_at) === kstDayKey(r.start_at) &&
        albumOf(other) === albumOf(r),
    )
    if (!hasPage && !twin) return []
    return [`${r.groups.name} : ${r.title}${twin ? ` — aussi chez ${twin.groups.name}` : ''}`]
  })
}

/** « Starship Entertainment · International: », « BPM Entertainment (2024-2026) », « StudioM25KISS ». */
const MISREAD = /''|[[\]{}|<>]{2}|:\s*(?:·|$)|\(|&\w+;|(?:Entertainment|Studio|Music)[A-Z\d]/

export function misreadAgencies({ groups }: HealthContext): HealthCheck[] {
  const misread = groups.filter(({ agency }) => agency && MISREAD.test(agency))
  return [
    {
      id: 'agency_wikitext_residue',
      label: 'Agences mal lues',
      severity: 'warn',
      count: misread.length,
      sample: misread.slice(0, SAMPLE_MAX).map(({ name, agency }) => `${name} : ${agency}`),
    },
  ]
}

/** Un bouton « X » qui ouvre KKBOX : chaque lien doit mener au service qu'il annonce. */
export function linksToAnotherSite({ groups }: HealthContext): HealthCheck[] {
  const wrong = groups.flatMap(({ name, links }) =>
    Object.entries((links ?? {}) as Record<string, string>)
      .filter(([key, url]) => LINK_KEYS.has(key) && siteOf(url) !== key)
      .map(([key, url]) => `${name} : ${key} → ${url}`),
  )
  return [
    {
      id: 'links_to_another_site',
      label: 'Liens vers un autre site que celui annoncé',
      severity: 'warn',
      count: wrong.length,
      sample: wrong.slice(0, SAMPLE_MAX),
    },
  ]
}

// Couverture des métadonnées de groupe (2026-08-23).
//
// `agency` vient du scraper de debuts, qui ne visite QUE les nouveaux
// groupes : la couverture était à l'envers (97/106 rookies contre 5/41
// vétérans). Sans ce check, elle re-pourrit au fil des ajouts manuels et
// personne ne le voit — la page d'un groupe culte affiche « debut 2013 » nu
// pendant qu'un rookie inconnu affiche son agence.
// `info` : c'est un backlog de complétude, pas un incident.
const READ_WITHIN_DAYS = 14
/** IU n'avait que neuf clips : le robot ne lisait que les artistes qui en avaient cinq ou moins. */
export async function unreadDiscographies({
  supabase,
  now,
}: HealthContext): Promise<HealthCheck[]> {
  const since = new Date(now.getTime() - READ_WITHIN_DAYS * 86_400_000).toISOString()
  const data = await fetchAllRows((from, to) =>
    supabase
      .from('groups')
      .select('name')
      .is('part_of', null)
      .lt('created_at', since)
      .or(`mv_recovery_checked_at.is.null,mv_recovery_checked_at.lt.${since}`)
      .order('name')
      .order('id')
      .range(from, to),
  )
  return [
    {
      id: 'unread_discographies',
      label: `Artistes dont les clips n’ont pas été comparés au wiki depuis ${READ_WITHIN_DAYS} jours`,
      severity: 'warn',
      count: data.length,
      sample: data.slice(0, SAMPLE_MAX).map(({ name }) => name),
    },
  ]
}

/** La page « Taeyeon » du wiki mène à neuf personnes : le robot s'y perdait, sans le dire. */
export async function soloistsWithoutWikiPage({ supabase }: HealthContext): Promise<HealthCheck[]> {
  const data = await fetchAllRows((from, to) =>
    supabase
      .from('groups')
      .select('name')
      .eq('is_solo', true)
      .is('wiki_page', null)
      .not('mv_recovery_checked_at', 'is', null)
      .order('name')
      .order('id')
      .range(from, to),
  )
  return [
    {
      id: 'soloists_without_wiki_page',
      label: 'Solistes dont la page n’a pas été trouvée sur Kpop Wiki',
      severity: 'warn',
      count: data.length,
      sample: data.slice(0, SAMPLE_MAX).map(({ name }) => name),
    },
  ]
}

/**
 * Un nom pour deux artistes n'en désigne aucun : « 기현 » était chez Kihyun et chez MONSTA X, et
 * un titre qui le porte allait au premier lu (2027-01-02).
 */
export function sharedNames({ groups }: HealthContext): HealthCheck[] {
  const bearers = groups
    .filter(({ part_of }) => !part_of)
    .flatMap(({ name, name_aliases }) => [
      { key: normalize(name), artist: name, written: null },
      ...name_aliases.map((alias) => ({ key: normalize(alias), artist: name, written: alias })),
    ])
  const shared = [...Map.groupBy(bearers, ({ key }) => key).values()].flatMap((same) => {
    const artists = [...new Set(same.map(({ artist }) => artist))]
    const alias = same.find(({ written }) => written)?.written
    return alias && artists.length > 1 ? [`${alias} : ${artists.join(', ')}`] : []
  })
  return [
    {
      id: 'shared_names',
      label: 'Autres noms portés par deux artistes',
      severity: 'warn',
      count: shared.length,
      sample: shared.slice(0, SAMPLE_MAX),
    },
  ]
}

/**
 * Sans abonnés connus, un groupe passe dernier partout où les plus suivis viennent d'abord.
 * BLACKPINK, BTS et Stray Kids ont manqué à l'accueil pendant trois jours (2027-01-02).
 */
export async function groupsWithoutFans({
  supabase,
  groups,
  now,
}: HealthContext): Promise<HealthCheck[]> {
  const since = new Date(now.getTime() - 365 * 86_400_000).toISOString()
  const [fans, stages] = await Promise.all([
    loadFans(supabase),
    fetchAllRows((from, to) =>
      supabase
        .from('events')
        .select('group_id')
        .eq('type', 'music_show')
        .eq('hidden', false)
        .gte('start_at', since)
        .order('id')
        .range(from, to),
    ),
  ])
  const onTv = new Set(stages.map(({ group_id }) => group_id))
  const unranked = groups
    .filter(({ id, is_solo }) => !is_solo && onTv.has(id) && !fans.has(id))
    .map(({ name }) => name)
    .sort()
  return [
    {
      id: 'groups_without_fans',
      label: 'Groupes vus à la télé, sans nombre d’abonnés',
      severity: 'warn',
      count: unranked.length,
      sample: unranked.slice(0, SAMPLE_MAX),
    },
  ]
}

/** « 이진솔 (에이프릴) » était chez JinSoul de LOONA : même prénom, autre famille (2026-12-30). */
export async function clipsOfNamesakes({ supabase }: HealthContext): Promise<HealthCheck[]> {
  const soloists = await fetchAllRows((from, to) =>
    supabase
      .from('groups')
      .select('name, name_aliases, members(real_name), events(title, type, hidden)')
      .eq('is_solo', true)
      .order('id')
      .range(from, to),
  )
  const wrong = soloists.flatMap(({ name, name_aliases, members, events }) => {
    const realName = members.find(({ real_name }) => real_name)?.real_name
    if (!realName) return []
    return events
      .filter(
        ({ title, type, hidden }) =>
          type === 'mv' && !hidden && isNamesake(title, [name, ...(name_aliases ?? [])], realName),
      )
      .map(({ title }) => `${name} : ${title}`)
  })
  return [
    {
      id: 'clips_of_namesakes',
      label: 'Clips d’un homonyme',
      severity: 'warn',
      count: wrong.length,
      sample: wrong.slice(0, SAMPLE_MAX),
    },
  ]
}

/** Un clip « d'un membre » n'a pas de sens chez un soliste, et sa page ne le montre pas. */
export async function hiddenSoloClips({ supabase }: HealthContext): Promise<HealthCheck[]> {
  const { data, error } = await supabase
    .from('events')
    .select('title, groups!inner(name, is_solo)')
    .eq('type', 'mv')
    .eq('mv_kind', 'member')
    .eq('hidden', false)
    .eq('groups.is_solo', true)
    .limit(100)
  if (error) throw new Error(`clips de solistes : ${error.message}`)
  return [
    {
      id: 'hidden_solo_clips',
      label: 'Clips de solistes absents de leur page',
      severity: 'warn',
      count: data.length,
      sample: data.slice(0, SAMPLE_MAX).map((e) => `${e.groups.name} : ${e.title}`),
    },
  ]
}

export async function groupsWithoutAgency({ supabase }: HealthContext): Promise<HealthCheck[]> {
  const rows = await fetchAllRows((from, to) =>
    supabase
      .from('groups')
      .select('name, agency, fandom_name, debut_date')
      .eq('is_solo', false)
      .is('disbanded_on', null)
      .neq('confidence', 'candidate')
      .order('id')
      .range(from, to),
  )
  const missing = rows.filter((g) => !g.agency?.trim())
  return [
    {
      id: 'group_meta_coverage',
      label: 'Groupes sans agence',
      severity: 'info',
      count: missing.length,
      sample: missing
        .slice(0, SAMPLE_MAX)
        .map((g) => `${g.name}${g.debut_date ? ` (debut ${g.debut_date.slice(0, 4)})` : ''}`),
    },
  ]
}
