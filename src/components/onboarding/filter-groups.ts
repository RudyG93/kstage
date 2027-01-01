import { findByName } from '@/lib/search/by-name'

export type OnboardingGroup = { id: string; slug: string; name: string; image: string | null }

/** Sans rien taper : les plus connus. Le serveur a envoyé tout le monde, déjà classé. */
export const DEFAULT_SHOWN = 30

/** Une recherche fouille toute la liste : on trouve SES artistes, pas seulement les trente premiers. */
export function filterGroups(
  groups: readonly OnboardingGroup[],
  query: string,
  aliases: ReadonlyMap<string, readonly string[]>,
): OnboardingGroup[] {
  if (!query.trim()) return groups.slice(0, DEFAULT_SHOWN)
  return findByName(groups, query, (group) => ({ ...group, aliases: aliases.get(group.slug) }))
}
