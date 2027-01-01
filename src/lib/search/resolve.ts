// Ce qu'une saisie désigne. Sans base de données : ces règles se testent une par une.
import { normalize } from '@/lib/scrapers/group-match'
import { fuzzyMatches, holds, isMisspelt, matchRank, MIN_FUZZY_LEN } from './fuzzy'
import { slugOfNickname } from './nicknames'

export interface Findable {
  id: string
  slug: string
  name: string
  /** En coréen, ou d'avant. */
  name_aliases: string[] | null
  /** Au Japon, en Chine. */
  other_names?: string[] | null
  agency?: string | null
}

const otherNames = ({ name_aliases, other_names }: Findable) => [
  ...(name_aliases ?? []),
  ...(other_names ?? []),
]

/**
 * `named` : un nom, entier ou commencé. `part` : un bout de nom, moins sûr que les mêmes mots
 * dans un titre. `guess` : une faute de frappe, qui ne compte que si rien d'autre ne répond.
 */
type Confidence = 'named' | 'part' | 'guess'

export interface Resolved {
  groupIds: string[]
  /** Les mots qui ne nomment personne : « 15th season », dans « apink 15th season ». */
  titleWords: string[]
  confidence: Confidence
}

const isLatin = (piece: string) => /^[a-z0-9]+$/.test(piece)
/** Un bout de nom ne désigne quelqu'un qu'à partir de quatre lettres, ou deux en coréen. */
const isTelling = (piece: string) => piece.length >= (isLatin(piece) ? 4 : 2)

/**
 * Sépare une saisie entre les artistes qu'elle nomme et le reste.
 *
 * Les mots se lisent ensemble avant de se lire un par un. Un par un, « black pink » ouvrait
 * Apink et PINKVERSE, « lee know » les clips de Mark Lee, « g dragon » ceux de Dragon Pony, et
 * « unknown person », l'album d'IU annoncé pour le surlendemain, ne trouvait rien (2027-01-01).
 */
export function resolveQuery(query: string, groups: readonly Findable[]): Resolved {
  const words = query.split(/\s+/).filter((word) => normalize(word))
  const joined = (from: number, to: number) => normalize(words.slice(from, to).join(''))
  const whole = joined(0, words.length)
  const people = groups.map((group) => ({
    id: group.id,
    slug: group.slug,
    name: normalize(group.name),
    names: [group.name, ...otherNames(group)].map(normalize).filter(Boolean),
  }))
  const idsWhere = (test: (person: (typeof people)[number]) => boolean) =>
    people.filter(test).map(({ id }) => id)
  const answer = (ids: Iterable<string>, rest: readonly string[], confidence: Confidence) => ({
    groupIds: [...new Set(ids)],
    titleWords: rest.filter((word) => word.length >= 2),
    confidence,
  })
  if (!whole) return answer([], [], 'named')

  // 1. Un nom entier, même écrit en plusieurs mots, le plus long d'abord.
  const named: string[] = []
  const rest: string[] = []
  for (let from = 0; from < words.length;) {
    let to = words.length
    let hits: string[] = []
    for (; to > from; to--) {
      const key = joined(from, to)
      const slug = slugOfNickname(key)
      hits = idsWhere((person) => person.names.includes(key) || person.slug === slug)
      if (hits.length > 0) break
    }
    if (hits.length === 0) rest.push(words[from])
    named.push(...hits)
    from = Math.max(to, from + 1)
  }
  if (named.length > 0) return answer(named, rest, 'named')

  // 2. Un nom en train de s'écrire : « stray ki ».
  if (whole.length >= 2) {
    const starting = idsWhere(({ names }) => names.some((name) => name.startsWith(whole)))
    if (starting.length > 0) return answer(starting, [], 'named')
  }

  // 3. Un nom entier mal écrit : « strey kids », « babymonstre ». Jamais un alias : en coréen, à
  // une syllabe près, « 에이비식스 » est quelqu'un d'autre.
  const misspelt = idsWhere(({ name }) => isMisspelt(whole, name))
  if (misspelt.length > 0) return answer(misspelt, [], 'guess')

  // 4. Un morceau de nom par mot. Plusieurs mots : ceux qui les ont tous, s'il y en a.
  const pieces = words.map((word) => {
    const piece = normalize(word)
    const holds = ({ names }: { names: string[] }) => names.some((name) => name.includes(piece))
    return { word, hits: isTelling(piece) ? idsWhere(holds) : [] }
  })
  const found = pieces.filter(({ hits }) => hits.length > 0)
  if (found.length > 0) {
    const common = found[0].hits.filter((id) => found.every(({ hits }) => hits.includes(id)))
    return answer(
      common.length > 0 ? common : found.flatMap(({ hits }) => hits),
      pieces.filter(({ hits }) => hits.length === 0).map(({ word }) => word),
      'part',
    )
  }

  // 5. Mot à mot, à une faute près : « babymonstre batter up ». Pas à quatre lettres, où
  // « bank » ressemblait à « Bang Ye Dam ».
  const guesses = words.map((word) => {
    const piece = normalize(word)
    const isLong = piece.length > MIN_FUZZY_LEN
    return { word, hits: isLong ? idsWhere(({ name }) => fuzzyMatches(piece, name)) : [] }
  })
  return answer(
    guesses.flatMap(({ hits }) => hits),
    guesses.filter(({ hits }) => hits.length === 0).map(({ word }) => word),
    'guess',
  )
}

/** Rangs d'une réponse, du meilleur au moins bon. `matchRank` donne 0, 1 ou 2. */
const ALIAS = 0.5
const AGENCY = 1.5
const GUESS = 4

/** Dans presque tous les noms d'agence : ils ne désignent personne. */
const COMMON_WORDS = new Set(['entertainment', 'ent', 'music', 'label', 'labels', 'records', 'the'])

/** Les artistes qui répondent à une saisie, les plus pertinents d'abord, puis les plus connus. */
export function rankGroups<T extends Findable>(
  groups: readonly T[],
  fans: ReadonlyMap<string, number>,
  query: string,
  limit: number,
): T[] {
  return answersTo(groups, fans, query)
    .slice(0, limit)
    .map(({ group }) => group)
}

/** Aucun ne porte vraiment ce nom : il a fallu supposer une faute de frappe. */
export const isOnlyGuess = (groups: readonly Findable[], query: string): boolean =>
  answersTo(groups, new Map(), query).every(({ rank }) => rank >= GUESS)

function answersTo<T extends Findable>(
  groups: readonly T[],
  fans: ReadonlyMap<string, number>,
  query: string,
): { group: T; rank: number }[] {
  const key = normalize(query)
  // « ∞! » n'a ni lettre ni chiffre : il se cherche tel quel.
  if (!key) {
    return groups.filter(({ name }) => name === query.trim()).map((group) => ({ group, rank: 0 }))
  }
  return groups
    .flatMap((group) => {
      const rank = rankOf(group, key)
      return rank === null ? [] : [{ group, rank }]
    })
    .sort((a, b) => a.rank - b.rank || (fans.get(b.group.id) ?? 0) - (fans.get(a.group.id) ?? 0))
}

function rankOf(group: Findable, key: string): number | null {
  if (slugOfNickname(key) === group.slug) return 0
  const name = normalize(group.name)
  const names = [
    { text: name, malus: 0 },
    { text: normalize(group.slug), malus: 0 },
    ...otherNames(group).map((alias) => ({ text: normalize(alias), malus: ALIAS })),
  ]
  const ranks = names
    .filter(({ text }) => holds(text, key))
    .map(({ text, malus }) => matchRank(key, text) + malus)
  const agency = (group.agency ?? '').split(/[\s·/]+/).map(normalize)
  if (agency.includes(key) && !COMMON_WORDS.has(key)) ranks.push(AGENCY)
  if (ranks.length > 0) return Math.min(...ranks)
  return fuzzyMatches(key, name) ? GUESS : null
}
