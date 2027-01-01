import { normalize } from '@/lib/scrapers/group-match'

interface MemberRow {
  id: string
  slug: string | null
  stage_name: string
  real_name: string | null
  other_names: string[] | null
  photo_url: string | null
  status: string
  canonical_id: string | null
  groups: { name: string; is_solo: boolean }
}

export interface BiasChoice {
  id: string
  name: string
  avatar: string | null
  /** Ses groupes actuels. */
  subtitle?: string
  /** Ce qui le trouve aussi, déjà normalisé. */
  aliases: string[]
}

/**
 * Un choix par artiste. Depuis que Jennie a sa page, sa fiche principale est chez elle, plus chez
 * Blackpink : ses groupes se lisent sur ses autres fiches. « blackpink » ne trouvait aucune des
 * quatre, « bts » aucun des sept (2027-01-02).
 */
export function biasChoices(members: readonly MemberRow[]): BiasChoice[] {
  const teams = new Map<string, MemberRow[]>()
  for (const member of members) {
    if (member.groups.is_solo) continue
    const person = member.canonical_id ?? member.id
    teams.set(person, [...(teams.get(person) ?? []), member])
  }
  return members
    .filter(({ canonical_id, slug }) => !canonical_id && slug)
    .map(({ id, stage_name, real_name, other_names, photo_url }) => {
      const inGroups = teams.get(id) ?? []
      const current = inGroups.filter(({ status }) => status === 'active')
      const names = inGroups.flatMap(({ groups }) => [
        groups.name,
        `${stage_name} ${groups.name}`,
        `${groups.name} ${stage_name}`,
      ])
      return {
        id,
        name: stage_name,
        avatar: photo_url ?? inGroups.find((member) => member.photo_url)?.photo_url ?? null,
        subtitle: current.map(({ groups }) => groups.name).join(', ') || undefined,
        aliases: [
          ...new Set(
            [real_name ?? '', ...(other_names ?? []), ...names].map(normalize).filter(Boolean),
          ),
        ],
      }
    })
}
