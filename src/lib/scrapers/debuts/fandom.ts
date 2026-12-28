/**
 * kpop.fandom.com (MediaWiki API) — détecteur primaire des debuts.
 * Vérifié live le 2026-07-12 : Category:{YYYY}_debuts liste les groupes AVANT
 * leur debut (AEN, debut 2026-08-05, présent en juillet), et l'infobox porte
 * date/label/membres/SNS/image. api.php passe sans challenge en local ; un 403
 * (Cloudflare, possible depuis les IPs Vercel) est remonté via `blocked` —
 * jamais d'échec silencieux.
 */

import { normalize } from '@/lib/scrapers/group-match'
import { USER_AGENT } from '@/lib/user-agent'

const API = 'https://kpop.fandom.com/api.php'

async function api<T>(
  params: Record<string, string>,
): Promise<{ data: T | null; blocked: boolean }> {
  const qs = new URLSearchParams({ ...params, format: 'json' })
  const res = await fetch(`${API}?${qs}`, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
  })
  if (res.status === 403) return { data: null, blocked: true }
  if (!res.ok) return { data: null, blocked: false }
  return { data: (await res.json()) as T, blocked: false }
}

/** Pageids par recherche plein-texte (résolution d'un groupe déjà en base). */
export async function searchPageIds(term: string, limit = 5): Promise<number[]> {
  const { data } = await api<{ query?: { search?: { pageid: number }[] } }>({
    action: 'query',
    list: 'search',
    srsearch: term,
    srlimit: String(limit),
  })
  return data?.query?.search?.map((s) => s.pageid) ?? []
}

/** Les pages dont le titre commence ainsi : « Jimin ( » → « Jimin (15&) », « Jimin (BTS) ». */
export async function searchTitles(prefix: string): Promise<string[]> {
  const { data } = await api<{ query?: { prefixsearch?: { title: string }[] } }>({
    action: 'query',
    list: 'prefixsearch',
    pssearch: prefix,
    pslimit: '50',
  })
  return data?.query?.prefixsearch?.map(({ title }) => title) ?? []
}

export interface CategoryMember {
  pageid: number
  title: string
}

/** Pages de la catégorie des debuts d'une année (namespace 0 uniquement). */
export async function fetchDebutCategory(
  year: number,
): Promise<{ members: CategoryMember[]; blocked: boolean }> {
  const { data, blocked } = await api<{
    query?: { categorymembers?: CategoryMember[] }
  }>({
    action: 'query',
    list: 'categorymembers',
    cmtitle: `Category:${year}_debuts`,
    cmnamespace: '0',
    cmlimit: '500',
  })
  return { members: data?.query?.categorymembers ?? [], blocked }
}

export interface FandomInfobox {
  name: string
  /** ISO date (YYYY-MM-DD) si la date de debut est concrète, sinon null. */
  debutDate: string | null
  label: string | null
  members: string[]
  youtubeHandle: string | null
  instagram: string | null
  /** Nom de fichier image de l'infobox (à résoudre via imageinfo). */
  imageFile: string | null
  /** Nature de la page : `{{Group infobox}}` vs `{{Artist infobox}}` —
      « members vide » ne veut PAS dire soliste (incident Yuqi/TOZ 2026-08-20 :
      groupes pré-debut sans lineup parsé créés is_solo à tort). */
  kind: 'group' | 'artist' | 'unknown'
  /** Nom du fandom (« ARMY », « MY ») — champ `fandom` de l'infobox. Il ne
      remplit que 6 lignes sur 259 alors que la page fandom le porte presque
      toujours. */
  fandomName: string | null
  /** Autres graphies officielles du nom (hangul, hanja, romanisation) — les
      chaînes coréennes titrent leurs MV « 미완소년(未完少年) 'PLUMA' MV », que
      le nom latin seul ne matche pas (MiiWAN : 0 MV malgré 33 vidéos trouvées,
      nuit 2026-08-21). Destinées à `groups.name_aliases`. */
  aliases: string[]
}

const MONTHS: Record<string, number> = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
}

/** « August 5, 2026 » (refs/liens wikitext tolérés autour) → « 2026-08-05 ». */
function parseDebutDate(raw: string): string | null {
  const cleaned = raw
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>|<ref[^>]*\/>/g, '')
    .replace(/\[\[|\]\]/g, '')
  const m = /([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})/.exec(cleaned)
  if (!m) return null
  const month = MONTHS[m[1].toLowerCase()]
  if (!month) return null
  return `${m[3]}-${String(month).padStart(2, '0')}-${String(Number(m[2])).padStart(2, '0')}`
}

/** Valeur d'un champ d'infobox : de `|field =` jusqu'au prochain `|xxx =` de premier niveau. */
/**
 * Valeur d'un champ d'infobox.
 *
 * `[ \t]*` après le `=`, surtout PAS `\s*` : un `\s*` gourmand traverse le
 * saut de ligne quand le champ est VIDE, et la capture démarre alors sur le
 * champ SUIVANT — le lookahead de fin ne peut plus s'appliquer à la position 0
 * et avale tout jusqu'au champ d'après.
 *
 * Constaté le 2026-08-23 sur `| label       = \n| current     = ` (page QQQ) :
 * l'agence enregistrée valait « | current = · * KB · * Jisung · * Nine ». Le
 * défaut valait pour TOUT champ vide — alias, membres, image compris.
 */
export function field(wikitext: string, name: string): string | null {
  const re = new RegExp(
    `\\|\\s*${name}\\s*=[ \\t]*([\\s\\S]*?)(?=\\n\\s*\\|\\s*[a-z_]+\\s*=|\\n\\}\\})`,
    'i',
  )
  const m = re.exec(wikitext)
  return m ? m[1].trim() : null
}

const stripMarkup = (s: string) =>
  s
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>|<ref[^>]*\/>/g, '')
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, '$1')
    .replace(/'''|''/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/**
 * Champ label/agency d'infobox → agence(s) COURANTE(S) lisible(s).
 *
 * Incident Yves 2026-08-20 : le champ liste l'HISTORIQUE des agences séparées
 * par `<br>` avec périodes `{{small|(2017–2023)}}` — stripMarkup jetait les
 * périodes et collait les noms (« Paix Per Mil GOLDEN MOON BlockBerryCreative
 * Hunus Entertainment »). Même classe : marqueurs de marché `'''KR:'''` non
 * nettoyés (x-in, pow, trendz…).
 *
 * Règles : segments par `<br>`/sauts de ligne ; si des marqueurs de marché
 * existent, ne garder que la section KR (marché principal) ; si des périodes
 * existent, ne garder que les segments « present » — sinon le premier ;
 * plusieurs agences courantes → jointes par « · ».
 */
export function parseAgency(raw: string): string | null {
  // Section KR d'abord (le raw entier, avant découpe) : «'''KR:''' A <br> B '''JP:''' C ».
  const krMatch = /'''\s*KR\s*:?\s*'''\s*:?([\s\S]*?)(?='''\s*[A-Z]{2}\s*:?\s*'''|$)/i.exec(raw)
  const scoped = krMatch ? krMatch[1] : raw
  const segments = scoped
    .split(/<br\s*\/?>|\n/i)
    .map((seg) => ({
      // « present » détecté AVANT stripMarkup ({{small|(2024–present)}} serait jeté).
      current: /present/i.test(seg),
      // Préfixe de marché toléré : « (Korea; 2018–2021) » (cas réel IZ*ONE) —
      // exiger l'année collée à la parenthèse re-collait tout l'historique.
      dated: /\([^)]*\d{4}[\s\S]*?\)|present/i.test(seg),
      name: stripMarkup(seg),
    }))
    .filter((s) => s.name)
  if (segments.length === 0) return null
  const anyDated = segments.some((s) => s.dated)
  const kept = anyDated ? segments.filter((s) => s.current) : segments
  const picked = kept.length > 0 ? kept : [segments[0]]
  return picked.map((s) => s.name).join(' · ') || null
}

/**
 * Un alias exploitable ? Ces valeurs alimentent `matchesGroup`, qui teste une
 * SOUS-CHAÎNE : un alias parasite est une mine. Les premiers scans du
 * 2026-08-21 ont produit « | origin = Seoul », « South Korea », « | katakana = »
 * et « Embio )}} » — le champ d'infobox débordait sur le suivant. « South
 * Korea » aurait attribué au groupe tout titre contenant ces mots.
 *
 * Règles : pas de résidu de syntaxe wikitext, une longueur plausible pour un
 * nom d'artiste, et aucun terme géographique/générique.
 */
const ALIAS_STOPWORDS = new Set([
  'south korea',
  'korea',
  'seoul',
  'japan',
  'china',
  'usa',
  'united states',
])

function isUsableAlias(value: string): boolean {
  const v = value.trim()
  if (v.length < 2 || v.length > 40) return false
  // Résidus de wikitext : séparateur de champ, égal, accolades, refs.
  if (/[|=<>{}[\]]/.test(v)) return false
  if (/\)\}\}|\{\{/.test(v)) return false
  if (ALIAS_STOPWORDS.has(v.toLowerCase())) return false
  // Doit contenir au moins une lettre (hangul, hanja, kana ou latine).
  return /\p{L}/u.test(v)
}

/**
 * Nature de la page par son template d'infobox — VÉRIFIÉ sur le wikitext réel
 * (2026-08-20) : kpop.fandom utilise `{{Infobox musical artist}}` pour les
 * GROUPES (aespa, TOZ — malgré le nom) et `{{Infobox person}}` pour les
 * personnes (Yves, pages membres). Les templates « Group/Artist infobox »
 * imaginés initialement n'existent pas sur ce wiki. L'espace s'écrit aussi
 * « _ » : 46 groupes sur 267, ILLIT et BABYMONSTER compris (2026-12-25).
 */
export function detectInfoboxKind(wikitext: string): FandomInfobox['kind'] {
  if (/\{\{Infobox[ _]person/i.test(wikitext)) return 'artist'
  if (/\{\{Infobox[ _](?:musical[ _]artist|group)/i.test(wikitext)) return 'group'
  return 'unknown'
}

/**
 * Parse l'infobox d'une page groupe/soliste. Null si la page n'a pas
 * d'infobox musicale (pages membres/chansons mélangées dans la catégorie).
 */
export async function fetchInfobox(
  pageid: number,
): Promise<{ infobox: FandomInfobox | null; blocked: boolean }> {
  const { data, blocked } = await api<{ parse?: { wikitext?: { '*': string } } }>({
    action: 'parse',
    pageid: String(pageid),
    prop: 'wikitext',
  })
  if (blocked || !data?.parse?.wikitext?.['*']) return { infobox: null, blocked }
  const wt = data.parse.wikitext['*']
  if (!/\{\{(?:Group |Artist |Musical artist |)infobox/i.test(wt) && !/\|\s*debut\s*=/i.test(wt)) {
    return { infobox: null, blocked: false }
  }
  const kind = detectInfoboxKind(wt)

  const membersRaw = field(wt, 'current') ?? field(wt, 'members')
  const members = membersRaw
    ? [...membersRaw.matchAll(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g)]
        .map((m) => m[1].trim())
        .filter((m) => m && !/^category:/i.test(m))
    : []

  // Graphies alternatives du nom. `hnaja` est une faute de frappe RÉELLE et
  // répandue du modèle fandom (constatée sur MiiWAN) — les deux orthographes
  // sont lues. Un alias n'est retenu que s'il diffère du nom principal.
  const aliasFields = ['hangul', 'hanja', 'hnaja', 'roman', 'japanese', 'chinese']
  const aliases = aliasFields
    .map((f) => field(wt, f))
    .filter((v): v is string => Boolean(v))
    .map(stripMarkup)
    .flatMap((v) => v.split(/[,;/]| or /i))
    .map((v) => v.trim())
    .filter(isUsableAlias)

  const nameRaw = field(wt, 'name')
  const fandomRaw = field(wt, 'fandom')
  const debutRaw = field(wt, 'debut')
  const labelRaw = field(wt, 'label') ?? field(wt, 'agency')
  const sns = `${field(wt, 'sns') ?? ''}\n${wt.slice(0, 4000)}`
  const imageRaw = field(wt, 'image')

  return {
    blocked: false,
    infobox: {
      name: nameRaw ? stripMarkup(nameRaw) : '',
      debutDate: debutRaw ? parseDebutDate(debutRaw) : null,
      label: labelRaw ? parseAgency(labelRaw) : null,
      // Même nettoyage que les alias : le champ déborde régulièrement sur le
      // suivant, et « South Korea » comme nom de fandom serait absurde.
      fandomName: (() => {
        if (!fandomRaw) return null
        // Le champ s'écrit « NOM (KR: 한글; JP: カナ)<ref>… » : on garde le nom
        // AVANT la parenthèse. Découper sur `;` laissait « aoring (KR: 아오링 »,
        // parenthèse ouverte comprise — et la forme `NOM (한글)` est celle de
        // presque toutes les pages (LUNÉ, 5TARZ, TURNING…).
        const v = stripMarkup(fandomRaw).split('(')[0]?.trim() ?? ''
        return isUsableAlias(v) ? v : null
      })(),
      members,
      kind,
      aliases: aliases.filter(
        (a) => a.toLowerCase() !== (nameRaw ? stripMarkup(nameRaw).toLowerCase() : ''),
      ),
      youtubeHandle: /\{\{YouTube@?\|([^}|]+)/i.exec(sns)?.[1]?.trim() ?? null,
      instagram: /\{\{Instagram\|([^}|]+)/i.exec(sns)?.[1]?.trim() ?? null,
      imageFile: imageRaw
        ? (/([^\n|[\]{}]+\.(?:png|jpe?g|webp))/i.exec(imageRaw)?.[1]?.trim() ?? null)
        : null,
    },
  }
}

/** La page désigne-t-elle ce nom, en latin ou dans une de ses autres écritures ? */
export function isPageOf(
  page: Pick<FandomInfobox, 'name' | 'aliases'>,
  displayName: string,
): boolean {
  const wanted = normalize(displayName)
  return wanted !== '' && [page.name, ...page.aliases].some((name) => normalize(name) === wanted)
}

/** La page Fandom d'un nom lu dans un programme, coréen compris. */
export async function findOnFandom(displayName: string): Promise<FandomInfobox | null> {
  for (const pageid of await searchPageIds(displayName)) {
    const { infobox, blocked } = await fetchInfobox(pageid)
    if (blocked) throw new Error('Fandom refuse le robot (403)')
    if (infobox?.name && isPageOf(infobox, displayName)) return infobox
  }
  return null
}

/** URL directe (static.wikia) d'un fichier image de l'infobox. */
export async function resolveImageUrl(imageFile: string): Promise<string | null> {
  const { data } = await api<{
    query?: { pages?: Record<string, { imageinfo?: { url?: string }[] }> }
  }>({
    action: 'query',
    titles: `File:${imageFile}`,
    prop: 'imageinfo',
    iiprop: 'url',
  })
  const pages = Object.values(data?.query?.pages ?? {})
  return pages[0]?.imageinfo?.[0]?.url ?? null
}
