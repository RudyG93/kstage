// Membres et groupes : fiches incomplètes, doublons, pages injoignables.
import { fetchAllRows } from '@/lib/supabase/paginate'
import { fileWords, loadRoster, withoutOwnPortrait } from '@/lib/images/portraits'
import { pagesToMove } from '@/lib/members/main-page'
import { isSamePerson } from '@/lib/members/matching'
import { samePersonInGroup } from '@/lib/members/names'
import type { DisputedDate } from '@/lib/scrapers/kpop-wiki/about'
import { SAMPLE_MAX, type HealthCheck, type HealthContext } from './context'

export type MemberRow = {
  id: string
  slug: string
  stage_name: string
  real_name: string | null
  birthday: string | null
  canonical_id: string | null
  group_id: string
  group_name: string
}

/**
 * Candidats « même personne dans deux groupes » non canonical-liés. La preuve
 * vit dans `isSamePerson` (src/lib/members/matching.ts) — source unique
 * partagée avec l'auto-lien de l'ingest, garde anti-homonymes incluse.
 */
export function findDuplicatePersonCandidates(members: readonly MemberRow[]): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      const a = members[i]
      const b = members[j]
      if (a.group_id === b.group_id) continue
      if (a.canonical_id != null || b.canonical_id != null) continue
      if (!isSamePerson(a, b)) continue
      const key = [a.id, b.id].sort().join('|')
      if (seen.has(key)) continue
      seen.add(key)
      out.push(
        `${a.stage_name} (${a.group_name}, ${a.slug}) ↔ ${b.stage_name} (${b.group_name}, ${b.slug})`,
      )
    }
  }
  return out
}

/** La même personne deux fois dans un groupe : la page montre deux cartes. */
export function membersListedTwice({ members }: HealthContext): HealthCheck[] {
  const pairs = members.flatMap((a, i) =>
    members
      .slice(i + 1)
      .filter((b) => a.group_id === b.group_id && a.id !== b.id && samePersonInGroup(a, b))
      .map((b) => `${a.stage_name} et ${b.stage_name} (${a.groups?.name})`),
  )
  return [
    {
      id: 'members_listed_twice',
      label: 'Artistes en double dans leur groupe',
      severity: 'warn',
      count: pairs.length,
      sample: pairs.slice(0, SAMPLE_MAX),
    },
  ]
}

// Membres actifs sans photo, groupés par groupe (pire d'abord).
export function membersWithoutPhoto({ members, groupById }: HealthContext): HealthCheck[] {
  const missing = members.filter((m) => m.status === 'active' && !m.photo_url)
  const byGroup = new Map<string, string[]>()
  for (const m of missing) {
    const name = groupById.get(m.group_id)?.name ?? '?'
    byGroup.set(name, [...(byGroup.get(name) ?? []), m.stage_name])
  }
  const sample = [...byGroup.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, SAMPLE_MAX)
    .map(([g, names]) => `${g} — ${names.length} sans photo (${names.slice(0, 5).join(', ')})`)
  return [
    {
      id: 'members_without_photo',
      label: 'Artistes sans photo',
      severity: 'warn',
      count: missing.length,
      sample,
    },
  ]
}

// Une fiche qui montre quelqu'un d'autre : le fichier nomme un autre membre, se
// dit photo de groupe, ou sert à plusieurs personnes. 134 fiches au 2026-12-24.
export async function membersWithWrongPhoto({ supabase }: HealthContext): Promise<HealthCheck[]> {
  const wrong = withoutOwnPortrait(await loadRoster(supabase)).filter((m) => m.photo_url)
  return [
    {
      id: 'members_wrong_photo',
      label: 'Artistes avec la photo de quelqu’un d’autre',
      severity: 'warn',
      count: wrong.length,
      sample: wrong
        .slice(0, SAMPLE_MAX)
        .map(
          (m) => `${m.stage_name} (${m.groups.slug}) — ${fileWords(m.photo_source_key!).join(' ')}`,
        ),
    },
  ]
}

// Groupes pre-debut / fraîchement débutés avec roster squelettique (≤2).
export function incompletePredebuts({ now, groups, members }: HealthContext): HealthCheck[] {
  const sixtyDaysAgo = new Date(now.getTime() - 60 * 86_400_000).toISOString().slice(0, 10)
  const memberCount = new Map<string, number>()
  for (const m of members) {
    memberCount.set(m.group_id, (memberCount.get(m.group_id) ?? 0) + 1)
  }
  const skeletal = groups
    // Une sous-unité de deux est complète : EXO-KASE.
    .filter((g) => !g.is_solo && !g.part_of && !g.disbanded_on)
    .filter((g) => g.debut_date && g.debut_date >= sixtyDaysAgo)
    .map((g) => ({ g, n: memberCount.get(g.id) ?? 0 }))
    .filter(({ n }) => n <= 2)
  return [
    {
      id: 'predebut_incomplete',
      label: 'Nouveaux groupes sans leurs membres (2 ou moins)',
      severity: 'warn',
      count: skeletal.length,
      sample: skeletal
        .slice(0, SAMPLE_MAX)
        .map(({ g, n }) => `${g.name} (${g.slug}) — ${n} membre(s), debut ${g.debut_date}`),
    },
  ]
}

// Solistes sans membre Soloist + agences avec wikitext résiduel
// (incident Yuqi/Yves 2026-08-20) : un groupe is_solo SANS membre
// position='Soloist' n'a ni page /artists, ni onglet Solo, ni career ; une
// agency avec `'''` = champ fandom collé sans parseAgency.
export async function solosWithoutSoloist({ supabase }: HealthContext): Promise<HealthCheck[]> {
  const solos = await fetchAllRows((from, to) =>
    supabase
      .from('groups')
      .select('slug, name, is_solo, members(position)')
      .eq('is_solo', true)
      .order('id')
      .range(from, to),
  )
  const broken = solos.filter((g) => !(g.members ?? []).some((m) => m.position === 'Soloist'))
  return [
    {
      id: 'solo_without_soloist_member',
      label: 'Solistes sans page artiste',
      severity: 'warn',
      count: broken.length,
      sample: broken.slice(0, SAMPLE_MAX).map((g) => `${g.name} (${g.slug})`),
    },
  ]
}

// Membre parasite dans une page solo (nuit 2026-08-21) : un artiste solo
// n'a QUE son membre `Soloist`. Toute autre row est un artefact — le plus
// souvent le GROUPE dont il fait partie, importé à l'envers depuis
// MusicBrainz, avec la date de formation en guise d'anniversaire
// (« WJSN CHOCOME » né le 2020-09-23 sur la page de Dayoung).
export async function soloExtraMembers({ supabase }: HealthContext): Promise<HealthCheck[]> {
  const soloRosters = await fetchAllRows((from, to) =>
    supabase
      .from('groups')
      .select('slug, members(slug, stage_name, position)')
      .eq('is_solo', true)
      .order('id')
      .range(from, to),
  )
  const soloExtras = soloRosters.flatMap((g) =>
    (g.members ?? [])
      .filter((m) => m.position !== 'Soloist')
      .map((m) => `${m.stage_name} (${m.slug ?? '?'}) sur /artists/${g.slug}`),
  )
  return [
    {
      id: 'solo_extra_members',
      label: 'Solistes avec un membre en trop',
      severity: 'warn',
      count: soloExtras.length,
      sample: soloExtras.slice(0, SAMPLE_MAX),
    },
  ]
}

// Membres sans slug (nuit 2026-08-21) : sans slug, member-card ne rend
// aucun lien, la recherche filtre la personne et le sitemap l'ignore — 40
// idols étaient injoignables (rosters entiers de NCT 127, NCT DREAM,
// Hearts2Hearts, izna, QWER, plus G-Dragon). Invisible de tout autre check.
export function membersWithoutSlug({ members }: HealthContext): HealthCheck[] {
  const noSlug = members.filter((m) => !m.slug)
  return [
    {
      id: 'members_without_slug',
      label: 'Artistes sans page',
      severity: 'warn',
      count: noSlug.length,
      sample: noSlug.slice(0, SAMPLE_MAX).map((m) => m.stage_name),
    },
  ]
}

// Noms de personnes au format sort-name (nuit 2026-08-21) : « Park,
// Han-bin » vient de MusicBrainz, s'affiche tel quel sur les pages
// membres, et signale presque toujours un DOUBLON de la même personne
// déjà présente sous son stage name (EVNNE : 9 rows pour 5 membres).
// Aucune photo fandom ne peut être trouvée pour un tel nom.
export function memberSortNames({ members }: HealthContext): HealthCheck[] {
  const sortNamed = members.filter((m) => /^[^,]+,\s+\S/.test(m.stage_name))
  return [
    {
      id: 'member_sort_names',
      label: 'Artistes au nom inversé (« Nom, Prénom »), sans doute en double',
      severity: 'warn',
      count: sortNamed.length,
      sample: sortNamed.slice(0, SAMPLE_MAX).map((m) => `${m.stage_name} (${m.slug})`),
    },
  ]
}

// Check INVERSE (review 2026-08-20) : un groupe non-solo à 0 membre =
// soit un vrai soliste au kind fandom irrésolu (créé en groupe par
// défaut), soit un roster jamais parsé — dans les deux cas une dette à
// revoir, invisible du check solo_without_soloist_member (is_solo=true).
export async function groupsWithoutMembers({ supabase }: HealthContext): Promise<HealthCheck[]> {
  const nonSolo = await fetchAllRows((from, to) =>
    supabase
      .from('groups')
      .select('slug, name, is_solo, members(id)')
      .eq('is_solo', false)
      .order('id')
      .range(from, to),
  )
  const memberless = nonSolo.filter((g) => (g.members ?? []).length === 0)
  return [
    {
      id: 'groups_without_members',
      label: 'Groupes sans aucun membre',
      severity: 'info',
      count: memberless.length,
      sample: memberless.slice(0, SAMPLE_MAX).map((g) => `${g.name} (${g.slug})`),
    },
  ]
}

/**
 * La page de quelqu'un, restée dans un groupe séparé, qu'il a quitté, ou qui n'est pas publié : Lee
 * Know avait disparu de Stray Kids, et Zhang Hao était encore chez ZEROBASEONE.
 */
export function misplacedPages({ members, groupById }: HealthContext): HealthCheck[] {
  const places = members.flatMap((member) => {
    const group = groupById.get(member.group_id)
    return group ? [{ ...member, group }] : []
  })
  const misplaced = pagesToMove(places)
  return [
    {
      id: 'misplaced_pages',
      label: 'Artistes dont la page est dans un groupe fini, ou pas publié',
      severity: 'warn',
      count: misplaced.length,
      sample: misplaced
        .slice(0, SAMPLE_MAX)
        .map(({ from, to }) => `${to.stage_name} (${from.group.name} → ${to.group.name})`),
    },
  ]
}

// Personnes dupliquées cross-groupe non liées (canonical_id NULL des 2 côtés).
export function duplicatePersons({ members }: HealthContext): HealthCheck[] {
  const rows: MemberRow[] = members.map((m) => ({
    id: m.id,
    slug: m.slug ?? '',
    stage_name: m.stage_name,
    real_name: m.real_name,
    birthday: m.birthday,
    canonical_id: m.canonical_id,
    group_id: m.group_id,
    group_name: (m.groups as { name: string }).name,
  }))
  const dups = findDuplicatePersonCandidates(rows)
  return [
    {
      id: 'duplicate_person_candidates',
      label: 'Même personne présente deux fois',
      severity: 'warn',
      count: dups.length,
      sample: dups.slice(0, SAMPLE_MAX),
    },
  ]
}

/**
 * Deux fiches reliées comme une seule personne, nées à deux dates : Takuto de TOZ passait pour celui
 * de N.TOP, son anniversaire manquait au calendrier, et sa page menait à l'autre (2027-01-02).
 */
export function linkedStrangers({ members, groupById }: HealthContext): HealthCheck[] {
  const byId = new Map(members.map((m) => [m.id, m]))
  const strangers = members.flatMap((m) => {
    const main = m.canonical_id ? byId.get(m.canonical_id) : undefined
    return main?.birthday && m.birthday && main.birthday !== m.birthday ? [{ m, main }] : []
  })
  const label = (m: HealthContext['members'][number]) =>
    `${m.stage_name} (${groupById.get(m.group_id)?.name}) ${m.birthday}`
  return [
    {
      id: 'linked_strangers',
      label: 'Fiches reliées, mais nées à deux dates',
      severity: 'warn',
      count: strangers.length,
      sample: strangers.slice(0, SAMPLE_MAX).map(({ m, main }) => `${label(m)} → ${label(main)}`),
    },
  ]
}

const WEEK_MS = 7 * 86_400_000

/** Les dates que le robot a trouvées différentes sur le wiki, et qui le sont encore. */
async function disputedDates(
  { supabase, now }: Pick<HealthContext, 'supabase' | 'now'>,
  field: 'disputed' | 'disputedDebuts',
  ours: ReadonlyMap<string, { label: string; date: string | null }>,
): Promise<string[]> {
  const { data: runs } = await supabase
    .from('scrape_log')
    .select('details')
    .eq('source', 'group_status')
    .gte('started_at', new Date(now.getTime() - WEEK_MS).toISOString())
  const wrong = (runs ?? [])
    .flatMap(({ details }) => (details as Record<string, DisputedDate[]> | null)?.[field] ?? [])
    .flatMap(({ id, wiki }) => {
      const one = ours.get(id)
      return !one || one.date === wiki ? [] : `${one.label} : ${one.date}, ${wiki} au wiki`
    })
  return [...new Set(wrong)]
}

/**
 * Gunwook (ZEROBASEONE) est né le 10 janvier, et on l'annonçait le 1er octobre : une date
 * plausible ne se remarque pas. Le robot compare chaque fiche au wiki une fois par semaine.
 */
export async function disputedBirthdays(context: HealthContext): Promise<HealthCheck[]> {
  const { members, groupById } = context
  const ours = members.map(({ id, stage_name, group_id, birthday }) => {
    const label = `${stage_name} (${groupById.get(group_id)?.name})`
    return [id, { label, date: birthday }] as const
  })
  const wrong = await disputedDates(context, 'disputed', new Map(ours))
  return [
    {
      id: 'disputed_birthdays',
      label: 'Dates de naissance différentes sur Kpop Wiki',
      severity: 'warn',
      count: wrong.length,
      sample: wrong.slice(0, SAMPLE_MAX),
    },
  ]
}

/** THE BOYZ a débuté le 6 décembre ; le calendrier fêtait le 31. */
export async function disputedDebuts(context: HealthContext): Promise<HealthCheck[]> {
  const ours = context.groups.map(
    ({ id, name, debut_date }) => [id, { label: name, date: debut_date }] as const,
  )
  const wrong = await disputedDates(context, 'disputedDebuts', new Map(ours))
  return [
    {
      id: 'disputed_debuts',
      label: 'Dates de débuts différentes sur Kpop Wiki',
      severity: 'warn',
      count: wrong.length,
      sample: wrong.slice(0, SAMPLE_MAX),
    },
  ]
}
