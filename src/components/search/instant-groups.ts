import { holds, matchRank } from '@/lib/search/fuzzy'
import { slugOfNickname } from '@/lib/search/nicknames'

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

/** Le nom exact d'abord, puis le début d'un nom ; à égalité, les plus connus (ordre reçu). */
export function filterGroups(groups: readonly InstantGroup[], query: string): InstantGroup[] {
  const key = normLite(query)
  if (!key) return []
  const nickname = slugOfNickname(key)
  const rankOf = ({ slug, name, aliases }: InstantGroup) =>
    slug === nickname
      ? 0
      : Math.min(
          ...[normLite(name), normLite(slug), ...aliases]
            // Jamais d'approximation : plusieurs alias sont des transcriptions qui
            // ressemblent à tout.
            .map((text) => (holds(text, key) ? matchRank(key, text) : Infinity)),
        )
  return groups
    .map((group) => ({ group, rank: rankOf(group) }))
    .filter(({ rank }) => rank < Infinity)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 5)
    .map(({ group }) => group)
}

export const instantGroupHref = (g: InstantGroup) =>
  g.artistSlug ? `/artists/${g.artistSlug}` : `/groups/${g.slug}`
