// À qui appartient une photo ? Règles pures, partagées par le robot Images et le
// contrôle quotidien.
//
// Fandom désigne une image « principale » par page, et ce n'est pas toujours le
// portrait : photo de groupe, pochette, ou visage d'un autre membre. Rosé a ainsi
// porté « BLACKPINK_Jennie_Deadline… » pendant cinq mois. Le nom du fichier le
// disait ; personne ne le lisait.

import { isSamePerson, type PersonEvidence } from '@/lib/members/matching'
import { compact, nameKeys } from '@/lib/members/names'
import type { ServiceClient } from '@/lib/supabase/service'

export type PhotoCredit = {
  author: string
  license: string
  licenseUrl: string | null
  sourceUrl: string
}

/** Lu en base, écrit depuis un site tiers : les adresses doivent être de vraies adresses web. */
export function readCredit(value: unknown): PhotoCredit | null {
  const { author, license, sourceUrl, licenseUrl } = (value ?? {}) as Partial<PhotoCredit>
  const isWeb = (url: unknown) => typeof url === 'string' && /^https?:\/\//.test(url)
  const isWhole =
    author && license && isWeb(sourceUrl) && (licenseUrl === null || isWeb(licenseUrl))
  return isWhole ? (value as PhotoCredit) : null
}

/** Une photo libre se reconnaît à sa clé ; la base exige alors son crédit (migration 0086). */
export const COMMONS_KEY = 'commons:'
/** Portrait choisi dans une vidéo officielle : même exigence (migration 0087). */
const VIDEO_KEY = 'youtube:'

/** Rudy l'a choisie : aucun robot n'y touche. */
export const isChosenByHand = (key: string | null): boolean =>
  key === 'admin' || !!key?.startsWith(VIDEO_KEY)

/** D'où vient une photo choisie à la main : de son téléphone, ou d'une vidéo officielle. */
export function originOf(video: { id: string; channel: string } | null): {
  photo_source_key: string
  photo_credit: PhotoCredit | null
} {
  if (!video) return { photo_source_key: 'admin', photo_credit: null }
  return {
    photo_source_key: `${VIDEO_KEY}${video.id}`,
    photo_credit: {
      author: video.channel,
      license: 'YouTube',
      licenseUrl: null,
      sourceUrl: `https://www.youtube.com/watch?v=${video.id}`,
    },
  }
}

export interface RosterMember extends PersonEvidence {
  photo_url: string | null
  photo_source_key: string | null
  photo_credit: unknown
  groups: { slug: string; name: string; links: unknown }
}

/** Tous les artistes. Paginé : PostgREST plafonne à 1 000 lignes. */
export async function loadRoster(supabase: ServiceClient): Promise<RosterMember[]> {
  const rows: RosterMember[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from('members')
      .select(
        'id, stage_name, real_name, birthday, canonical_id, group_id, photo_url, photo_source_key, photo_credit, groups!inner(slug, name, links)',
      )
      .order('id')
      .range(from, from + 999)
    if (error) throw new Error(`members: ${error.message}`)
    rows.push(...(data ?? []))
    if (!data || data.length < 1000) return rows
  }
}

/** « Doyoung » et « DOYOUNG » de NCT DOJAEJUNG : une personne, deux fiches. */
export function samePerson(a: PersonEvidence, b: PersonEvidence): boolean {
  return (a.canonical_id ?? a.id) === (b.canonical_id ?? b.id) || isSamePerson(a, b)
}

/** Le fichier d'une adresse Fandom : « …/images/7/75/<fichier>/revision/latest?cb=… ». */
export function fileWords(source: string): string[] {
  const file = /\/images\/[^/]+\/[^/]+\/([^/?]+)/.exec(source)?.[1] ?? source
  let name = file
  try {
    name = decodeURIComponent(file)
  } catch {
    // Un % isolé dans le nom : on le lit tel quel.
  }
  return name
    .replace(/\.\w+$/, '')
    .split(/[^\p{L}\p{N}]+/u)
    .map(compact)
    .filter(Boolean)
}

/** Mots entiers, éventuellement collés : « Kim_Dong_Han » nomme « Donghan ». */
export function names(words: string[], keys: Set<string>): boolean {
  return words.some((_, from) =>
    [1, 2, 3, 4].some((length) => keys.has(words.slice(from, from + length).join(''))),
  )
}

const GROUP_SHOT = ['group', 'logo', 'allmembers', 'coverart']

/**
 * Ce fichier montre-t-il bien cette personne ? On ne refuse que sur preuve : il
 * nomme un autre membre du groupe, ou se dit photo de groupe, logo ou pochette.
 */
export function showsPerson(
  source: string,
  person: { stage_name: string; real_name: string | null },
  others: readonly { stage_name: string }[],
): boolean {
  const words = fileWords(source)
  if (names(words, nameKeys(person.stage_name, person.real_name))) return true
  // Trois lettres au moins : « V » ou « K » se trouvent dans n'importe quel titre.
  const someoneElse = others.some(({ stage_name }) => {
    const key = compact(stage_name)
    return key.length >= 3 && names(words, new Set([key]))
  })
  return !someoneElse && !names(words, new Set(GROUP_SHOT))
}

/**
 * « AM8IC_Chen… » : le Chen d'AM8IC, pas celui d'EXO. Fandom commence le nom du fichier par le
 * groupe, et cinq artistes portaient ainsi la photo d'un homonyme.
 */
function showsNamesake(
  words: string[],
  member: RosterMember,
  byGroupName: ReadonlyMap<string, readonly RosterMember[]>,
): boolean {
  const mine = compact(member.stage_name)
  return [1, 2, 3, 4].some((length) => {
    const crowd = byGroupName.get(words.slice(0, length).join('')) ?? []
    return (
      names(words.slice(length), new Set([mine])) &&
      crowd.some((other) => compact(other.stage_name) === mine) &&
      !crowd.some((other) => samePerson(other, member))
    )
  })
}

/** Les artistes sans portrait à eux : aucun, celui d'un autre, ou une photo de groupe. */
export function withoutOwnPortrait(roster: readonly RosterMember[]): RosterMember[] {
  const byGroup = new Map<string, RosterMember[]>()
  const byPhoto = new Map<string, RosterMember[]>()
  const byGroupName = Map.groupBy(roster, (member) => compact(member.groups.name))
  for (const member of roster) {
    byGroup.set(member.group_id, [...(byGroup.get(member.group_id) ?? []), member])
    const key = member.photo_source_key
    if (key) byPhoto.set(key, [...(byPhoto.get(key) ?? []), member])
  }
  return roster.filter((member) => {
    const key = member.photo_source_key
    if (!member.photo_url) return true
    // Choisie à la main, libre (trouvée par identifiant) ou d'origine inconnue.
    if (!key || isChosenByHand(key) || key.startsWith(COMMONS_KEY)) return false
    const others = (byGroup.get(member.group_id) ?? []).filter((o) => !samePerson(o, member))
    if (!showsPerson(key, member, others)) return true
    if (showsNamesake(fileWords(key), member, byGroupName)) return true
    const shared = (byPhoto.get(key) ?? []).some((other) => !samePerson(other, member))
    return shared && !names(fileWords(key), nameKeys(member.stage_name, member.real_name))
  })
}
