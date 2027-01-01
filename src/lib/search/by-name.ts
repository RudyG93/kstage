import { normalize } from '@/lib/scrapers/group-match'
import { holds, isMisspelt, matchRank } from './fuzzy'
import { slugOfNickname } from './nicknames'

export interface Named {
  name: string
  slug?: string
  /** Déjà passés par `normalize` : « 방탄소년단 », « zb1 », l'ancien nom d'un groupe. */
  aliases?: readonly string[]
}

/**
 * Chercher un artiste dans une liste déjà chargée. Une seule règle pour tous les champs du
 * site : « straykids », « skz » et « 스트레이 키즈 » sont Stray Kids. Le nom exact d'abord, puis
 * le début d'un nom ; à égalité, l'ordre reçu.
 */
export function namedExactly<T>(
  items: readonly T[],
  query: string,
  namesOf: (item: T) => Named,
): T[] {
  const key = normalize(query)
  if (!key) return []
  const nickname = slugOfNickname(key)
  const rankOf = ({ name, slug = '', aliases = [] }: Named) =>
    slug && slug === nickname
      ? 0
      : Math.min(
          ...[normalize(name), normalize(slug), ...aliases].map((text) =>
            holds(text, key) ? matchRank(key, text) : Infinity,
          ),
        )
  return items
    .map((item) => ({ item, rank: rankOf(namesOf(item)) }))
    .filter(({ rank }) => rank < Infinity)
    .sort((a, b) => a.rank - b.rank)
    .map(({ item }) => item)
}

/**
 * La même recherche, qui accepte une faute de frappe quand rien ne répond : « strey kids ».
 * Sur le nom seulement : plusieurs alias sont des transcriptions qui ressemblent à tout.
 */
export function findByName<T>(
  items: readonly T[],
  query: string,
  namesOf: (item: T) => Named,
): T[] {
  const found = namedExactly(items, query, namesOf)
  if (found.length > 0) return found
  const key = normalize(query)
  return items.filter((item) => isMisspelt(key, normalize(namesOf(item).name)))
}
