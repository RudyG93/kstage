import { normalize } from '../group-match'
import { infoboxField, stripMarkup } from './wikitext'

/** Ce qu'un membre a sorti seul, d'après la discographie de sa page. */
export interface SoloCareer {
  /** Albums, mini-albums et single albums. */
  discs: number
  singles: number
  lastYear: number
}

const DISC = /studio album|full album|mini album|single album|extended play|^eps?$/i
const SINGLE = /\bsingles?\b/i
/** Invité chez un autre, ou un remix de ce qui est déjà compté. */
const NOT_ALONE = /collab|feature|guest|particip|promot|remix/i

export function soloCareer(wikitext: string): SoloCareer {
  const career: SoloCareer = { discs: 0, singles: 0, lastYear: 0 }
  const start = /^==\s*Discography\s*==\s*$/im.exec(wikitext)
  if (!start) return career
  const [section] = wikitext.slice(start.index + start[0].length).split(/^==[^=]/m)
  let heading = ''
  for (const line of section.split('\n')) {
    heading = /^={3,6}\s*(.*?)\s*={3,6}/.exec(line)?.[1] ?? heading
    if (!line.startsWith('*') || NOT_ALONE.test(heading)) continue
    if (DISC.test(heading)) career.discs += 1
    else if (SINGLE.test(heading)) career.singles += 1
    else continue
    career.lastYear = Math.max(career.lastYear, Number(/\((\d{4})\)/.exec(line)?.[1] ?? 0))
  }
  return career
}

const SINGLES_FOR_A_PAGE = 3
const YEARS = 3

/**
 * De quoi remplir une page : un disque à soi, ou trois singles. Chez les groupes arrivés par le
 * robot, plus jeunes ou moins connus, un disque de moins de trois ans.
 */
export function deservesPage(career: SoloCareer, isKnownGroup: boolean, year: number): boolean {
  if (isKnownGroup) return career.discs > 0 || career.singles >= SINGLES_FOR_A_PAGE
  return career.discs > 0 && career.lastYear > year - YEARS
}

/**
 * Tous ses noms, celui de sa page d'abord : « Evan » pour Heeseung. La première phrase les donne en gras, et en coréen
 * comme l'écrivent les émissions : « '''Lee Minhyuk''' (이민혁), also known as '''HUTA''' ».
 */
export function namesOf(title: string, wikitext: string): string[] {
  const own = [
    title.replace(/\s*\([^)]*\)$/, ''),
    stripMarkup(infoboxField(wikitext, 'name') ?? ''),
  ]
  // « formerly known as Jessica » : ce nom est aujourd'hui celui de quelqu'un d'autre.
  const [sentence] = /^'''.*$/m.exec(wikitext)?.[0].split(/\.\s|\bis an?\b|\bformerly\b/) ?? ['']
  const bold = [...sentence.matchAll(/'''([^']+)'''/g)].map(([, name]) => name.trim())
  const korean = /[가-힣][가-힣 ]*[가-힣]/.exec(sentence)?.[0]
  const names = [...own, ...bold, korean ?? ''].filter((name) => normalize(name))
  return names.filter((name, i) => names.findIndex((n) => normalize(n) === normalize(name)) === i)
}

/**
 * « Lee Ji-eun (이지은) » → « Lee Ji-eun ». KOPIS ne donne que ce nom-là : sans lui, un concert
 * d'IU en Corée restait un doute.
 */
export function birthNameOf(wikitext: string): string | null {
  const field = infoboxField(wikitext, 'birth_name')?.replace(/<!--[\s\S]*?(?:-->|$)/g, '')
  // Un nom par ligne, un par pays : Tiffany s'appelait « Stephanie Young Hwang Hwang Mi-young ».
  const [first] = (field ?? '').split(/<br\s*\/?>/i)
  // « Kim Sung–min » : un tiret de machine à écrire.
  const [name] = stripMarkup(first)
    .replace(/–/g, '-')
    .split(/\s*[(（/]/)
  return /^\p{Script=Latin}[\p{Script=Latin}\s.'’"-]+$/u.test(name) ? name.trim() : null
}

/** « {{Instagram|nayeonyny}} » dans la fiche. */
export function instagramOf(wikitext: string): string | null {
  const handle = /\{\{\s*Instagram\s*\|\s*([\w.]+)/i.exec(infoboxField(wikitext, 'sns') ?? '')?.[1]
  return handle ? `https://www.instagram.com/${handle}` : null
}
