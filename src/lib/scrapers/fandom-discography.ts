/**
 * Découverte de MV par la DISCOGRAPHIE fandom (nuit 2026-08-21).
 *
 * Problème résolu — constat prod : la chaîne YouTube « officielle » d'un
 * groupe ne contient souvent AUCUN MV. Cas d'école OURBIRTHDAY (debut
 * 19/08/2026) : 84 uploads de Shorts et contenus quotidiens sur sa chaîne,
 * pendant que son MV « SQUEEZY » vit sur la chaîne **JYP Entertainment**.
 * Scraper sa chaîne mille fois n'aurait jamais rien donné — c'est pour ça que
 * le bouton « relancer » de /admin/robots ne résolvait rien.
 *
 * L'autre chemin (découverte par `search.list`) coûte 100 units par requête
 * sur un quota de recherche quotidien étroit, épuisé dès qu'on l'utilise pour
 * de bon (429 constaté le 21/08). Il ne peut pas être la réponse de masse.
 *
 * Ici : les pages fandom de singles/albums portent les **liens YouTube directs
 * des MV**, quelle que soit la chaîne qui les héberge. On lit la discographie
 * du groupe (gratuit), on en extrait les videoIds, et on laisse le pipeline
 * existant (`scrapeGroup` avec `uploads` injectés) appliquer TOUS ses gates :
 * titre officiel, appartenance au groupe, durée ≥ 75 s, dédup ±14 j, slug,
 * mv_kind. Coût YouTube : 1 unit par lot de 50 vidéos.
 */

import { MUSIC_VIDEO } from '@/lib/comebacks/story'
import { normalize } from './group-match'
import { fetchLeads } from './kpop-wiki/client'
import { parseReleasePage } from './kpop-wiki/release-page'
import { birthNameOf, namesOf } from './kpop-wiki/solo-career'

export const PAGE_NOT_FOUND = 'page fandom introuvable'

/**
 * Titres des pages de sorties (singles, albums, EP) listées dans la section
 * Discography d'une page groupe. Les sections voisines (Filmography, Trivia,
 * Members…) sont exclues : elles lient des émissions et des personnes.
 */
function parseDiscographyPages(wt: string): string[] {
  // Section « ==Discography== » jusqu'au prochain titre de niveau 2.
  const start = /^==\s*Discography\s*==/im.exec(wt)
  if (!start) return []
  const rest = wt.slice(start.index + start[0].length)
  const end = /^==[^=]/m.exec(rest)
  const section = end ? rest.slice(0, end.index) : rest

  const pages: string[] = []
  for (const m of section.matchAll(/\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]/g)) {
    const title = m[1].trim()
    // Liens de catégorie/fichier/interwiki : jamais des pages de sortie.
    if (!title || /^(?:category|file|image|w|wikipedia)?:/i.test(title)) continue
    if (!pages.includes(title)) pages.push(title)
  }
  return pages
}

/** videoIds YouTube cités dans un wikitext (watch?v=, youtu.be, embed). */
function parseYouTubeIds(wt: string): string[] {
  const ids: string[] = []
  const re =
    /(?:youtube\.com\/(?:watch\?(?:[^"\s]*&)?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/g
  for (const m of wt.matchAll(re)) {
    if (!ids.includes(m[1])) ids.push(m[1])
  }
  return ids
}

/** Le disque est-il de lui seul, ou de plusieurs artistes, comme une bande originale ? */
export type Credit = 'alone' | 'together'

export interface DiscographyScan {
  /** videoIds trouvés sur les pages de sorties (ordre de découverte). */
  videoIds: string[]
  /** Parmi elles, les clips de ses propres disques, d'après le wiki. */
  clips: ReadonlyMap<string, Credit>
  /** Ses noms et son nom de naissance, d'après sa page. */
  names: readonly string[]
  birthName: string | null
  /** Page groupe introuvable ou sans section Discography. */
  reason: string | null
}

const nameOf = (page: string) => normalize(page.replace(/\s*\([^)]*\)$/, ''))
/** « Vertical music video », « Original Seo Taiji music video » : à côté du clip. */
const BESIDE = /\b(?:vertical|behind|performance|making|teaser|dance|special|original)\b/i

/** Trois vidéos citées sur quatre : inutile de les demander à YouTube. */
const NOT_A_CLIP =
  /\b(?:teasers?|trailers?|behind|making|practice|sketch|jacket|concept|highlight|preview|sampler|spoiler|reaction|interview|episode|audio|lyrics?|live|stage|relay)\b/i

/**
 * Scanne la discographie fandom d'un groupe et renvoie les videoIds cités.
 * `pageTitle` = titre exact de la page fandom (ex. « OURBIRTHDAY »).
 *
 * Toutes ses pages, cinquante par requête. Une par une, on s'arrêtait à la dix-huitième :
 * « 3D » de Jung Kook était la dix-neuvième, et IU avait neuf clips sur cinquante (2026-12-30).
 */
export async function scanFandomDiscography(
  pageTitle: string,
  read = fetchLeads,
): Promise<DiscographyScan> {
  const artist = (await read([pageTitle], { whole: true })).get(pageTitle)
  // « Jimin » existe, mais ne fait qu'orienter vers ses homonymes.
  if (!artist || /\{\{\s*disambig/i.test(artist.wikitext))
    return { videoIds: [], clips: new Map(), names: [], birthName: null, reason: PAGE_NOT_FOUND }

  const pages = await read(parseDiscographyPages(artist.wikitext), { whole: true })
  const videoIds = new Set<string>()
  const clips = new Map<string, Credit>()
  const own = new Set([pageTitle, artist.title].map(nameOf))
  for (const page of pages.values()) {
    const release = parseReleasePage(page)
    const labels = new Map(release?.videos.map(({ id, label }) => [id, label]))
    for (const id of parseYouTubeIds(page.wikitext))
      if (!NOT_A_CLIP.test(labels.get(id) ?? '')) videoIds.add(id)
    if (!release?.artists.some((name) => own.has(nameOf(name)))) continue
    const credit = release.artists.length === 1 ? 'alone' : 'together'
    for (const { id, label } of release.videos)
      if (MUSIC_VIDEO.test(label) && !BESIDE.test(label)) clips.set(id, credit)
  }
  // Un rookie n'a parfois pas encore de discographie, mais sa page cite déjà le clip.
  for (const id of parseYouTubeIds(artist.wikitext)) videoIds.add(id)
  return {
    videoIds: [...videoIds],
    clips,
    names: namesOf(artist.title, artist.wikitext),
    birthName: birthNameOf(artist.wikitext),
    reason: videoIds.size === 0 ? 'aucun lien MV' : null,
  }
}
