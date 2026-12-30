import { countKnown } from './cast'
import type { ShowDetail } from './client'

/**
 * Qui joue ? KOPIS n'a pas de champ « artiste », seulement un titre libre :
 * « ATEEZ WORLD TOUR: ZERO TO ALL [인천] », « First Track #1 LUCY & N.Flying ».
 * Et « HIGHLIGHT Ⅴ » est le concert de Touched, « We on the moon », celui de
 * Kwangmin. Un nom trouvé ne suffit donc pas : il faut qu'il soit à la place de
 * l'artiste, ou que la distribution le confirme. Le reste est « à vérifier ».
 */
export interface Act {
  id: string
  name: string
  name_aliases: readonly string[]
  is_solo: boolean
  members: readonly { stage_name: string; real_name: string | null }[]
}

export type Verdict = 'yes' | 'doubt'

/** Ce qui suit un nom d'artiste sur une affiche : « ATEEZ WORLD TOUR », « 캣츠아이 첫 단독 ». */
const SHOW_WORDS = new RegExp(
  `^\\s+(?:${[
    '\\d+(?:st|nd|rd|th)',
    '(?:first|second|third|debut|comeback|encore|special|birthday|anniversary|solo|official)',
    '(?:world|global|asia|korea|national|fan|stadium|arena|dome)',
    '(?:concert|tour|live|showcase|festival|festa|party|season|fancon|fanmeeting|fanconcert)',
    '(?:in|the|at)',
    '\\d+주년',
    '(?:첫|단독|전국|월드|아시아|연말|신년|데뷔|컴백|내한|스페셜|앵콜|앙코르)',
    '(?:콘서트|투어|공연|라이브|팬미팅|팬콘|팬콘서트|쇼케이스|페스티벌)',
  ].join('|')})(?![\\p{L}\\p{N}])`,
  'iu',
)
/** Ce qui le précède : rien, « 기념공연, », « LUCY & », « Rolling Quartz x », « #1. ». */
const BEFORE_NAME = /(?:^|[,&/|+]|\s[x×]|#\d+\.?)\s*$/iu
const AFTER_NAME = /^\s*(?:$|[,:&/|+([]|[x×]\s)/iu
const AFTER_COLON = /:\s*$/

const fold = (text: string) => text.normalize('NFKC').toLowerCase()
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')

/** « [서울 (앵콜) ] » dit la ville, pas l'artiste. */
const withoutBrackets = (title: string) => title.replace(/\[[^\]]*\]/g, ' ').trim()

/** Où le nom est écrit, en entier : ni « EXO-KASE » pour EXO, ni « LIVE » pour IVE. */
function findName(title: string, name: string): { before: string; after: string } | null {
  const pattern = escape(fold(name)).replace(/\s+/g, '\\s*')
  const match = new RegExp(
    `(?<![\\p{L}\\p{N}]|[\\p{L}\\p{N}][-'’])${pattern}(?![\\p{L}\\p{N}]|[-'’][\\p{L}\\p{N}])`,
    'u',
  ).exec(title)
  return (
    match && {
      before: title.slice(0, match.index),
      after: title.slice(match.index + match[0].length),
    }
  )
}

/** « SF9 », « N.Flying », « AxMxP » : aucun mot ne s'écrit ainsi. « Highlight », si. */
const isUnmistakable = (name: string) => /\p{Ll}\p{Lu}|\d|\S[^\p{L}\p{N}\s]\S/u.test(name)

/** `null` : ce titre ne parle pas de lui. */
export function judge(title: string, act: Act, detail: ShowDetail): Verdict | null {
  const text = fold(withoutBrackets(title))
  const place = [act.name, ...act.name_aliases]
    .map((name) => findName(text, name))
    .find((found) => found !== null)
  if (!place) return null

  const ours = act.members.flatMap((m) => [m.stage_name, m.real_name])
  const known = countKnown(detail.cast, act.is_solo ? [act.name, ...ours] : ours)
  if (act.is_solo) return known > 0 ? 'yes' : 'doubt'
  if (known >= 2) return 'yes'
  // La distribution est complète, et personne n'est à nous : un homonyme.
  if (detail.cast.length > 0 && !detail.castIsCut && act.members.length > 2) return 'doubt'

  const isNamed = AFTER_NAME.test(place.after) || SHOW_WORDS.test(place.after)
  if (!isNamed) return 'doubt'
  if (BEFORE_NAME.test(place.before)) return 'yes'
  // Après deux-points vient d'habitude le titre du concert, pas l'artiste.
  return AFTER_COLON.test(place.before) && isUnmistakable(act.name) ? 'yes' : 'doubt'
}

/** « JEONGHAN X JOSHUA » : à deux, c'est le concert de leur groupe, comme leurs clips. */
export function groupOfDuo(title: string, acts: readonly Act[]): Act | null {
  const text = fold(withoutBrackets(title))
  if (!/\s[x×&]\s/u.test(text)) return null
  const isNamed = ({ stage_name }: { stage_name: string }) => findName(text, stage_name) !== null
  return acts.find((act) => !act.is_solo && act.members.filter(isNamed).length >= 2) ?? null
}

/** Faut-il demander le détail de ce concert ? */
export function mentions(title: string, act: Act): boolean {
  const text = fold(withoutBrackets(title))
  return [act.name, ...act.name_aliases].some((name) => findName(text, name) !== null)
}

/**
 * Le nom du concert, sans l'artiste : « ATEEZ WORLD TOUR: ZERO TO ALL [인천] » →
 * « ZERO TO ALL ». À plusieurs sur l'affiche, ou sans titre à lui : tout.
 */
export function showName(title: string, act: Act): string {
  const whole = withoutBrackets(title)
    .replace(/\s+/g, ' ')
    .replace(/\((?:앵콜|앙코르)\)/, '(Encore)')
  const text = fold(whole)
  // Replier change parfois la longueur : dans ce cas, on ne découpe pas.
  if (text.length !== whole.length) return whole
  for (const name of [act.name, ...act.name_aliases]) {
    const place = findName(text, name)
    if (!place) continue
    // « JEONG EUNJI SOLO CONCERT » : un soliste porte parfois son nom de famille.
    const isFirst = /(?:^|,\s)$/.test(place.before) || (act.is_solo && !/\s\S/.test(place.before))
    const rest = /^[^,:&×]*?(?:\s[x×]\s|[&])/.test(place.after)
      ? null
      : /^[^,:]*[,:]\s*(.+)$/.exec(place.after)
    if (!isFirst || !rest) return whole
    return whole.slice(whole.length - rest[1].length).trim()
  }
  return whole
}
