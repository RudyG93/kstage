import { stripMarkup } from './wikitext'

/**
 * Ce qu'une fiche dit de l'artiste lui-même : son agence, le nom de ses fans, ses comptes. Pur.
 *
 * Les champs `label`, `agency` et `fandom` gardent tout l'historique, une ligne par nom :
 * « [[YG Entertainment]] {{small|(2011–2023)}} ».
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
 * garde la dernière. Le distributeur japonais ou américain n'est montré que s'il est seul, et qu'il
 * n'est pas resté là après la dernière agence : U-KISS n'est plus chez Avex Trax.
 */
export function parseAgency(raw: string, isOver = false): string | null {
  // « Unrevealed agency » ; un nom resté en coréen ne se lirait pas.
  const all = readNames(raw).filter(
    ({ name }) => /[a-z\d]/i.test(name) && !/unrevealed/i.test(name),
  )
  const isNewcomer = all.every(({ isPast }) => !isPast)
  const live = all.filter(
    ({ isPast, isForeign, isCurrent }) => !isPast && (!isForeign || isCurrent || isNewcomer),
  )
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

const at = (site: string) => (id: string) => `https://${site}/${id}`
const twitter = { key: 'twitter', url: at('twitter.com') }
const youtube = {
  key: 'youtube',
  url: (id: string) =>
    /^UC[\w-]{22}$/.test(id)
      ? `https://www.youtube.com/channel/${id}`
      : `https://www.youtube.com/@${id}`,
}
/** Modèle du wiki → clé de `groups.links`, et adresse. */
const SITES: Record<string, { key: string; url: (id: string) => string }> = {
  instagram: { key: 'instagram', url: at('www.instagram.com') },
  twitter,
  x: twitter,
  tiktok: { key: 'tiktok', url: (id) => `https://www.tiktok.com/@${id.toLowerCase()}` },
  facebook: { key: 'facebook', url: at('www.facebook.com') },
  weverse: { key: 'weverse', url: at('weverse.io') },
  soundcloud: { key: 'soundcloud', url: at('soundcloud.com') },
  youtube,
  'youtube@': youtube,
}

/** « {{X|officl_theboyz}}{{Sup|(Official)}} », ou « '''JP:''' » en tête d'une liste. */
const ACCOUNT =
  /'''\s*([A-Za-z. ]{2,20}?)\s*:?\s*'''|\{\{\s*([A-Za-z@]+)\s*\|\s*@?([^{}|]+?)\s*(?:\|[^{}]*)?\}\}((?:\s*(?:\{\{\s*(?:sup|small)\s*\|[^{}]*\}\}|<(?:sup|small)>[^<]*<\/(?:sup|small)>))*)/gi

export interface Account {
  /** Le sien : le coréen avant les autres, l'officiel avant le personnel. */
  url: string
  /** Ceux qui peuvent le représenter : l'officiel, celui des membres, le personnel d'un soliste. */
  ids: string[]
  /** Les autres : le japonais, le second, celui de l'équipe. */
  others: string[]
}

/**
 * Ses comptes, par site. « (second) » est celui que VIVIZ a ouvert en changeant d'agence. Un
 * compte japonais ne compte que s'il est seul : le bouton Instagram de TWICE y menait.
 */
export function parseAccounts(raw: string): Map<string, Account> {
  const found: { site: string; id: string; url: string; rank: number }[] = []
  let market = ''
  // « {{small|'''Japan:'''}} » est un pays, pas un compte.
  const field = raw.replace(/\{\{small\|('''[^{}]*)\}\}/gi, '$1')
  for (const [, country, template, id, note] of field.matchAll(ACCOUNT)) {
    if (country) market = country
    const known = SITES[template?.toLowerCase()]
    if (!known || !/^[\p{L}\p{N}._-]+$/u.test(id)) continue
    const isHome = market === '' || KOREA.test(market)
    const isTheirs = !/\((?:staff|fan|sec\.|side)/i.test(note)
    const isMain = /\((?:off|main|prim|current|second)/i.test(note)
    const rank = isHome && isTheirs ? 2 + Number(isMain) * 2 + Number(!note) : Number(isHome)
    found.push({ site: known.key, id: id.toLowerCase(), url: known.url(id), rank })
  }
  return new Map(
    [...Map.groupBy(found, ({ site }) => site)].map(([site, all]) => {
      const [own, others] = [all.filter(({ rank }) => rank > 1), all.filter(({ rank }) => rank < 2)]
      const [best] = all.toSorted((a, b) => b.rank - a.rank)
      return [
        site,
        { url: best.url, ids: own.map(({ id }) => id), others: others.map(({ id }) => id) },
      ]
    }),
  )
}

/** « https://www.tiktok.com/@aespa_official?lang=fr » → « aespa_official ». */
export function accountId(url: string): string {
  const { pathname, searchParams } = new URL(url)
  const parts = decodeURIComponent(pathname).split('/').filter(Boolean)
  // « facebook.com/people/Nom/6156… », « facebook.com/profile.php?id=6157… ».
  const id =
    searchParams.get('id') ?? (/^(?:people|pages)$/.test(parts[0]) ? parts.at(-1) : parts[0])
  return (id ?? '').replace(/^@/, '').toLowerCase()
}
