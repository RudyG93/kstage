// Portraits libres : Wikidata dit qui est membre du groupe, Wikimedia Commons
// donne la photo, son auteur et sa licence. Gratuit, sans clé, fait pour les robots.
//
// Le groupe est retrouvé par son identifiant Spotify ou YouTube, jamais par son
// nom : « Bliss » ou « Aura » désignent aussi des groupes de rock.

import type { PhotoCredit } from '@/lib/images/portraits'
import { nameKeys } from '@/lib/members/names'
import { decodeHtmlEntities } from '@/lib/scrapers/html-entities'
import { parseSpotifyArtistId } from '@/lib/spotify'
import { USER_AGENT } from '@/lib/user-agent'

// Wikimedia demande de se présenter et de laisser une adresse.
const HEADERS = {
  'User-Agent': USER_AGENT,
  Accept: 'application/json',
}
const TIMEOUT_MS = 45_000
// Le nouveau service de requêtes ; l'ancien (query.wikidata.org) ferme en juin 2027.
const SPARQL = 'https://query-next.wikidata.org/sparql'
/** Une des tailles que Wikimedia garde prêtes ; les autres sont refusées. */
const WIDTH = 960
const COMMONS = 'https://commons.wikimedia.org/w/api.php'

export interface FreePortrait {
  /** Identifiant Spotify ou YouTube du groupe. */
  groupKey: string
  person: string
  names: Set<string>
  birthday: string | null
  file: string
}

/** Les identifiants d'un groupe que Wikidata connaît aussi. */
export function groupKeys(links: unknown): string[] {
  const { spotify, youtube } = (links ?? {}) as Record<string, string | undefined>
  const channel = /youtube\.com\/channel\/(UC[\w-]{22})/.exec(youtube ?? '')?.[1]
  return [parseSpotifyArtistId(spotify), channel].filter((id): id is string => !!id)
}

/**
 * La question part dans le corps de la demande : dans l'adresse, elle grandit avec le nombre
 * d'artistes, et Wikidata refuse une adresse de plus de 5 000 caractères environ.
 */
async function ask<T>(url: string, question: Record<string, string>): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: HEADERS,
    body: new URLSearchParams(question),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`${new URL(url).hostname} : HTTP ${res.status}`)
  return (await res.json()) as T
}

interface SparqlAnswer {
  results: { bindings: Record<string, { value: string } | undefined>[] }
}

/**
 * Les membres de ces groupes qui ont une photo libre. Le « ? » du chemin compte aussi l'artiste
 * lui-même : PSY n'est membre de rien, et restait sans portrait.
 */
export async function findFreePortraits(keys: readonly string[]): Promise<FreePortrait[]> {
  const safe = [...new Set(keys)].filter((key) => /^[\w-]+$/.test(key))
  if (safe.length === 0) return []
  const values = safe.map((key) => `"${key}"`).join(' ')
  const query = `
    PREFIX wd: <http://www.wikidata.org/entity/>
    PREFIX wdt: <http://www.wikidata.org/prop/direct/>
    PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
    PREFIX skos: <http://www.w3.org/2004/02/skos/core#>
    SELECT ?key ?person ?birthday ?image (GROUP_CONCAT(DISTINCT ?name; separator="|") AS ?names) WHERE {
      VALUES ?key { ${values} }
      ?group wdt:P1902|wdt:P2397 ?key .
      ?person (wdt:P463|^wdt:P527)? ?group .
      ?person wdt:P31 wd:Q5 ; wdt:P18 ?image ; rdfs:label|skos:altLabel ?name .
      FILTER(LANG(?name) = "en")
      OPTIONAL { ?person wdt:P569 ?birthday }
    } GROUP BY ?key ?person ?birthday ?image`
  return readPortraits(await ask<SparqlAnswer>(SPARQL, { format: 'json', query }))
}

function readPortraits(answer: SparqlAnswer): FreePortrait[] {
  return answer.results.bindings.flatMap(({ key, person, names, birthday, image }) => {
    const file = image && decodeURIComponent(image.value.split('/Special:FilePath/')[1] ?? '')
    if (!key || !person || !names || !file) return []
    return {
      groupKey: key.value,
      person: person.value,
      names: nameKeys(...names.value.split('|')),
      birthday: birthday?.value.slice(0, 10) ?? null,
      file,
    }
  })
}

/**
 * Les photos de ce membre parmi celles de son groupe. Le nom désigne, la date de
 * naissance départage ; dans le doute, rien.
 */
export function portraitsOf(
  member: { stage_name: string; real_name: string | null; birthday: string | null },
  portraits: readonly FreePortrait[],
): string[] {
  const mine = nameKeys(member.stage_name, member.real_name)
  const named = portraits.filter(({ names }) => [...mine].some((key) => names.has(key)))
  const born = named.filter((p) => p.birthday && p.birthday === member.birthday)
  const found = born.length > 0 ? born : named
  const people = new Set(found.map((p) => p.person))
  return people.size === 1 ? [...new Set(found.map((p) => p.file))] : []
}

export interface FreeFile {
  /** Identifie le fichier pour toujours, même renommé. */
  pageId: number
  url: string
  /** Année de la prise de vue, si elle est connue. */
  year: number
  credit: PhotoCredit
}

interface CommonsAnswer {
  query?: {
    pages?: {
      pageid?: number
      title: string
      imageinfo?: {
        thumburl?: string
        descriptionurl?: string
        extmetadata?: Record<string, { value: string } | undefined>
      }[]
    }[]
  }
}

const sameTitle = (file: string) => file.replace(/_/g, ' ')

/** L'adresse, l'auteur et la licence de chaque fichier. Sans licence claire, il est ignoré. */
export async function describeFiles(files: readonly string[]): Promise<Map<string, FreeFile>> {
  const found = new Map<string, FreeFile>()
  for (let i = 0; i < files.length; i += 50) {
    const answer = await ask<CommonsAnswer>(COMMONS, {
      action: 'query',
      format: 'json',
      formatversion: '2',
      prop: 'imageinfo',
      iiprop: 'url|extmetadata',
      iiurlwidth: String(WIDTH),
      iiextmetadatafilter: 'Artist|License|LicenseShortName|LicenseUrl|DateTimeOriginal',
      titles: files
        .slice(i, i + 50)
        .map((file) => `File:${file}`)
        .join('|'),
    })
    for (const [file, free] of readFiles(answer)) found.set(file, free)
  }
  return found
}

function readFiles(answer: CommonsAnswer): Map<string, FreeFile> {
  const files = new Map<string, FreeFile>()
  for (const { pageid, title, imageinfo } of answer.query?.pages ?? []) {
    const info = imageinfo?.[0]
    const meta = info?.extmetadata
    const author = plainText(meta?.Artist?.value)
    const license = meta?.LicenseShortName?.value
    if (!pageid || !info?.thumburl || !info.descriptionurl || !license || !author) continue
    if (!/^(cc0|cc-by(-sa)?-\d|pd)/.test(meta?.License?.value ?? '')) continue
    if (!new URL(info.thumburl).hostname.endsWith('.wikimedia.org')) continue
    files.set(sameTitle(title.replace(/^File:/, '')), {
      pageId: pageid,
      url: info.thumburl,
      year: Number(/\b(19|20)\d\d\b/.exec(plainText(meta?.DateTimeOriginal?.value))?.[0] ?? 0),
      credit: {
        author,
        license,
        licenseUrl: meta?.LicenseUrl?.value ?? null,
        sourceUrl: info.descriptionurl,
      },
    })
  }
  return files
}

/** La plus récente : un portrait de 2024 plutôt qu'un de 2016. */
export function mostRecent(
  files: Map<string, FreeFile>,
  names: readonly string[],
): FreeFile | undefined {
  return names
    .flatMap((name) => files.get(sameTitle(name)) ?? [])
    .reduce<FreeFile | undefined>(
      (best, file) => (best && best.year >= file.year ? best : file),
      undefined,
    )
}

/** L'auteur arrive en HTML, avec un lien vers son profil. */
function plainText(html: string | undefined): string {
  return decodeHtmlEntities((html ?? '').replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
}
