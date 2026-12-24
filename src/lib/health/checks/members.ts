// Membres et groupes : fiches incomplètes, doublons, pages injoignables.
import { isSamePerson } from '@/lib/members/matching'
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

// Photos PARTAGÉES entre plusieurs membres : fandom renvoie l'image
// principale de la page, qui est la photo de GROUPE (ou une pochette, ou un
// logo d'émission) dès que la page perso n'a pas de portrait. Résultat : une
// grille où sept visages sont identiques. Le garde d'écriture est posé depuis
// le 2026-08-21 ; ce check compte ce qui reste à nettoyer.
export async function membersSharingPhoto({ supabase }: HealthContext): Promise<HealthCheck[]> {
  const owners = new Map<string, string[]>()
  for (let from = 0; ; from += 1000) {
    const { data: page } = await supabase
      .from('members')
      .select('stage_name, photo_source_key, groups!inner(name)')
      .not('photo_source_key', 'is', null)
      .neq('photo_source_key', 'admin')
      .range(from, from + 999)
    if (!page || page.length === 0) break
    for (const m of page) {
      const key = m.photo_source_key as string
      const label = `${m.stage_name} (${(m.groups as { name: string }).name})`
      owners.set(key, [...(owners.get(key) ?? []), label])
    }
    if (page.length < 1000) break
  }
  const shared = [...owners.entries()]
    .filter(([, list]) => list.length > 1)
    .sort((a, b) => b[1].length - a[1].length)
  return [
    {
      id: 'members_sharing_photo',
      label: 'Artistes qui portent la même image qu’un autre',
      severity: 'warn',
      count: shared.reduce((n, [, list]) => n + list.length, 0),
      sample: shared
        .slice(0, SAMPLE_MAX)
        .map(
          ([key, list]) =>
            `${list.length}× ${list.slice(0, 4).join(', ')} — ${key.split('/').pop()?.slice(0, 60)}`,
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
    .filter((g) => !g.is_solo && !g.disbanded_on && g.debut_date && g.debut_date >= sixtyDaysAgo)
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
  const { data: solos } = await supabase
    .from('groups')
    .select('slug, name, is_solo, members(position)')
    .eq('is_solo', true)
    .limit(1000)
  const broken = (solos ?? []).filter(
    (g) => !(g.members ?? []).some((m) => m.position === 'Soloist'),
  )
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
  const { data: soloRosters } = await supabase
    .from('groups')
    .select('slug, members(slug, stage_name, position)')
    .eq('is_solo', true)
    .limit(1000)
  const soloExtras = (soloRosters ?? []).flatMap((g) =>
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
  const { data: nonSolo } = await supabase
    .from('groups')
    .select('slug, name, is_solo, members(id)')
    .eq('is_solo', false)
    .limit(1000)
  const memberless = (nonSolo ?? []).filter((g) => (g.members ?? []).length === 0)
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
 * Une personne n'a qu'une page : sa fiche de groupe renvoie vers sa fiche solo.
 * Si la solo n'est pas publiée (pas d'image), la personne disparaît des deux.
 */
export function peopleHiddenBySolo({ members, groupById }: HealthContext): HealthCheck[] {
  const byId = new Map(members.map((m) => [m.id, m]))
  const isPublished = (groupId: string) => Boolean(groupById.get(groupId)?.image_url)
  const hidden = members.filter((m) => {
    const main = m.canonical_id ? byId.get(m.canonical_id) : undefined
    return main && isPublished(m.group_id) && !isPublished(main.group_id)
  })
  return [
    {
      id: 'people_hidden_by_solo',
      label: 'Artistes introuvables à cause de leur fiche solo sans image',
      severity: 'warn',
      count: hidden.length,
      sample: hidden
        .slice(0, SAMPLE_MAX)
        .map((m) => `${m.stage_name} (${groupById.get(m.group_id)?.name})`),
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
