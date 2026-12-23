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

// `[^a-z0-9]` réduisait « 방탄소년단 » ou « 에스파 » à la chaîne vide : une saisie
// en hangul ne pouvait RIEN matcher. On garde toutes les lettres et tous les
// chiffres, quel que soit l'alphabet — même règle que `normalize()` côté
// serveur, dont les alias envoyés par /api/search/groups sortent déjà.
const normLite = (s: string) =>
  s
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}+/gu, '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}]+/gu, '')

/** Groupes pré-triés par notoriété : l'ordre reçu est conservé. */
export function filterGroups(groups: readonly InstantGroup[], query: string): InstantGroup[] {
  const n = normLite(query)
  if (!n) return []
  const target = n === 'gidle' ? 'idle' : n // alias (G)I-DLE, cf. queries.ts
  return groups
    .filter(
      (g) =>
        normLite(g.name).includes(n) ||
        normLite(g.name).includes(target) ||
        normLite(g.slug).includes(target) ||
        // Alias en containment seulement — jamais d'approximation : plusieurs
        // sont des romanisations bruitées qui matcheraient tout.
        g.aliases.some((a) => a.includes(n)),
    )
    .slice(0, 5)
}

export const instantGroupHref = (g: InstantGroup) =>
  g.artistSlug ? `/artists/${g.artistSlug}` : `/groups/${g.slug}`
