// Les noms écrits autrement, lus sur Kpop Wiki : « 에스파 », « カリナ ». Pour qui cherche un
// artiste dans son alphabet, et pour reconnaître un titre de vidéo coréen. Pur.
import { infoboxField, stripMarkup } from './wikitext'

/** Coréen, chinois, japonais, thaï. Le « ー » de « イ・ミンホー » n'appartient à aucun. */
const LETTER = String.raw`[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}ー]`
const OTHER_ALPHABET = new RegExp(LETTER, 'u')
const WORDS = new RegExp(`${LETTER}(?:[\\p{M}・ ]*${LETTER}|\\p{M})*`, 'gu')

const distinct = (names: readonly string[]) => [...new Set(names)]

const BREAK = /<br\s*\/?>|\n|&bull;|•|[,;]/i
const DEBRIS = /[|=<>{}[\]]/

/**
 * Un nom par ligne : sans les séparer, « 에이비식스 » et son nom d'avant les débuts ne faisaient
 * qu'un, qu'aucun titre ne portait.
 */
function namesIn(wikitext: string, fields: readonly string[]): string[] {
  const names = fields
    .flatMap((field) => (infoboxField(wikitext, field) ?? '').split(BREAK))
    .filter((line) => !/pre-debut|former|other/i.test(line))
    .map((line) =>
      stripMarkup(line)
        .replace(/\s*\([^)]*\)$/, '')
        // « 에이엔 ) » : la fin d'un modèle mal fermé.
        .replace(/^([^(]*?)[\s)]+$/, '$1')
        .trim(),
    )
    .filter((name) => name.length >= 2 && name.length <= 40)
    .filter((name) => OTHER_ALPHABET.test(name) && !DEBRIS.test(name))
  return distinct(names)
}

/** Ceux d'un groupe en coréen, sur sa fiche. `hnaja` : la faute est dans le modèle du wiki. */
export const koreanNames = (wikitext: string) => namesIn(wikitext, ['hangul', 'hanja', 'hnaja'])

/**
 * Ceux du Japon et de la Chine. Pour la recherche seulement : « カード » est KARD, et le mot
 * « carte », que les robots liraient dans un titre de vidéo.
 */
export const foreignNames = (wikitext: string) =>
  namesIn(wikitext, ['chinese', 'japanese', 'katakana'])

const NOTES = /<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/gi

/** Sans ses modèles, même emboîtés : la fiche, les citations, les renvois. */
function withoutTemplates(wikitext: string): string {
  const shorter = wikitext.replace(/\{\{[^{}]*\}\}/g, '')
  return shorter === wikitext ? wikitext : withoutTemplates(shorter)
}

/**
 * Ceux d'une personne : « '''Karina''' (Korean: 카리나; Japanese: カリナ) is… », puis son état
 * civil. Le nom de scène d'abord. Rien d'une page d'homonymes, qui parle de plusieurs.
 */
export function personNames(wikitext: string): string[] {
  if (/\{\{\s*Disambig/i.test(wikitext)) return []
  // Les notes d'abord : le titre d'une vidéo citée n'est pas un nom.
  const page = wikitext.replace(NOTES, '')
  const opening = /'''[\s\S]{1,300}?\b(?:is|was|are|were)\b/.exec(withoutTemplates(page))?.[0] ?? ''
  const birthName = infoboxField(page, 'birth_name') ?? ''
  return distinct(`${stripMarkup(opening)}\n${stripMarkup(birthName)}`.match(WORDS) ?? [])
}
