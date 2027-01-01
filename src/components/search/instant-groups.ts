import { namedExactly } from '@/lib/search/by-name'

export type InstantGroup = {
  slug: string
  name: string
  image: string | null
  isSolo: boolean
  /** Slug /artists/ du membre canonique quand le « groupe » est un soliste. */
  artistSlug: string | null
  /** Alias déjà normalisés côté serveur (hangul, « ZB1 », ancien nom). */
  aliases: string[]
}

let loading: Promise<InstantGroup[]> | null = null

/**
 * Tous les groupes, chargés une seule fois puis filtrés dans le navigateur : la
 * recherche répond à chaque lettre, sans attendre le serveur.
 */
export function loadGroups(): Promise<InstantGroup[]> {
  loading ??= fetch('/api/search/groups')
    .then(async (res) => {
      if (!res.ok) throw new Error(`search groups: ${res.status}`)
      return ((await res.json()) as { groups: InstantGroup[] }).groups
    })
    .catch(() => {
      loading = null // on réessaiera à la prochaine lettre
      return []
    })
  return loading
}

/** Les cinq premiers, sans deviner : la réponse du serveur, elle, pardonne les fautes. */
export const filterGroups = (groups: readonly InstantGroup[], query: string): InstantGroup[] =>
  namedExactly(groups, query, (group) => group).slice(0, 5)

export const instantGroupHref = (g: InstantGroup) =>
  g.artistSlug ? `/artists/${g.artistSlug}` : `/groups/${g.slug}`
