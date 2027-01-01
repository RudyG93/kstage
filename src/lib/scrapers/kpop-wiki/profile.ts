import { stripMarkup } from './wikitext'

/**
 * L'agence et le nom du fandom, lus dans une fiche. Les deux champs gardent tout l'historique, une
 * ligne par nom : « [[YG Entertainment]] {{small|(2011–2023)}} ». Pur.
 */

interface Named {
  name: string
  /** « (2024–present) », « (current) ». */
  isCurrent: boolean
  /** « (2017–2023) », « (former) ». */
  isPast: boolean
  /** La maison de disques d'un autre pays, ou un nom qui ne renvoie qu'à Wikipédia. */
  isForeign: boolean
}

const KOREA = /^(?:kr|korea|south korea)$/i
const ELSEWHERE =
  /\b(?:jp|japan|us|usa|u\.s\.a|north america|cn|china|taiwan|philippines|thailand|vietnam|uk|europe|international|global|worldwide)\b/i
/** « '''KR:''' » en tête d'une liste, seul ou collé à la précédente. */
const MARKET = /'''\s*([A-Za-z. ]{2,20}?)\s*:?\s*'''\s*:?/g
const ON_WIKIPEDIA = /\{\{WP\|(?!ko)|\[\[:?w(?:ikipedia)?:(?!c:)|\[https?:/i

function readNames(raw: string): Named[] {
  const names: Named[] = []
  let market = ''
  const lines = raw
    .replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(MARKET, (all, name: string) =>
      KOREA.test(name) || ELSEWHERE.test(name) ? `\n@${name}\n` : all,
    )
    .replace(/\{\{small\|([^{}]*)\}\}/gi, '$1')
    .split(/<br\s*\/?>|\n/i)
  for (const line of lines) {
    if (line.startsWith('@')) {
      market = line.slice(1)
      continue
    }
    const text = stripMarkup(line.replace(/\[https?:\S+ ([^\]]+)\]/g, '$1'))
    const [name, note = ''] = text.split(/\s*\((.*)/)
    if (!/[\p{L}\p{N}]/u.test(name)) continue
    const isCurrent = /\b(?:present|current)\b/i.test(note)
    names.push({
      name: name.replace(/^[*•\s]+/, '').trim(),
      isCurrent,
      isPast: !isCurrent && /\d{4}|\b(?:former|trainee|pre-debut)\b/i.test(note),
      isForeign:
        ON_WIKIPEDIA.test(line) ||
        (ELSEWHERE.test(note) && !/korea/i.test(note)) ||
        (market !== '' && !KOREA.test(market)),
    })
  }
  return names
}

/** Le premier choix qui laisse quelqu'un. */
const narrowed = (names: Named[], keep: (one: Named) => boolean) => {
  const kept = names.filter(keep)
  return kept.length > 0 ? kept : names
}

/**
 * Son agence d'aujourd'hui, ou les deux s'il en a deux ; `null` s'il n'en a plus. Un groupe séparé
 * garde la dernière. Le distributeur japonais ou américain n'est montré que s'il est seul.
 */
export function parseAgency(raw: string, isOver = false): string | null {
  // « Unrevealed agency » ; un nom resté en coréen ne se lirait pas.
  const all = readNames(raw).filter(
    ({ name }) => /[a-z\d]/i.test(name) && !/unrevealed/i.test(name),
  )
  const live = all.filter(({ isPast }) => !isPast)
  const now = narrowed(
    narrowed(live, ({ isForeign }) => !isForeign),
    ({ isCurrent }) => isCurrent,
  )
  const names = now.length > 0 || !isOver ? now : all.slice(0, 1)
  return [...new Set(names.map(({ name }) => name))].join(' · ') || null
}

const PLACES = new Set(['south korea', 'korea', 'seoul', 'japan', 'china', 'usa', 'united states'])

/** Le champ déborde parfois sur le suivant : « | origin = Seoul », « South Korea », « Embio )}} ». */
const isUsable = ({ name }: Named): boolean =>
  name.length >= 2 &&
  name.length <= 40 &&
  !/[|<>{}[\]]| = /.test(name) &&
  !PLACES.has(name.toLowerCase())

/**
 * Le nom de ses fans, sans sa version coréenne : « LUNÉ (루네) » → LUNÉ. `isSure` : la fiche en
 * donne plusieurs et dit lequel est le bon, « LOCKETS (current) », « VLIGHT (former) ».
 */
export function parseFandom(raw: string): { name: string; isSure: boolean } | null {
  const all = readNames(raw).filter(isUsable)
  const [fandom] = narrowed(
    all.filter(({ isPast }) => !isPast),
    ({ isCurrent }) => isCurrent,
  )
  // « JayEffect / JWalkerz » : deux noms sur une ligne.
  const name = fandom?.name.split(/\s*(?:&bull;|•|\s\/\s)\s*/)[0]
  return name ? { name, isSure: all.length > 1 } : null
}
