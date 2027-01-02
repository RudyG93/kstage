import { displaySongTitle } from '@/lib/events/title'
import type { Translate } from '@/lib/i18n/translate'

/**
 * Clé de CHANSON depuis un titre de vidéo : deux clips qui s'affichent sous le
 * même nom ont la même clé. « LEMONADE », « LEMONADE (Zedd Remix) » et
 * « LEMONADE » en Performance Video sont UNE chanson, donc une seule vignette ;
 * le reste se retrouve sous « Other versions » de la page du clip.
 */

/** Parenthèse qui nomme une DÉCLINAISON : « (Zedd Remix) », « (Side B) »… */
const VARIANT_PAREN_RE =
  /\([^()]*\b(?:remix|re:works|mix|ver|version|edit|inst|instrumental|side\s*[ab]|part\.?\s*\d|pt\.?\s*\d|korean|japanese|english|chinese)\b[^()]*\)/gi

/** Reprises de danse : « [RIIZE - Boom Boom Bass] AmbiO ver. » ne laisse que « ver ». */
const NOT_A_SONG = new Set(['ver', 'version', 'mv', 'performance', 'dance', 'cover', 'special'])

export function songTitleKey(videoTitle: string, groupName?: string | null): string {
  // La parenthèse part AVANT : derrière elle, le « MV » final n'est plus final
  // (« KILLING ME MV (JP Ver.) ») et resterait collé au titre.
  const bare = videoTitle.replace(VARIANT_PAREN_RE, ' ').replace(/\s+/g, ' ').trim()
  const key = displaySongTitle(bare, groupName)
    // « BOOMBOOM Dance Ver. » s'affiche « BOOMBOOM (Dance Ver.) » : même chanson.
    .replace(VARIANT_PAREN_RE, ' ')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
  return NOT_A_SONG.has(key) ? '' : key
}

/** Ce qui distingue une version des autres, pour l'étiqueter à l'écran. */
export function versionLabel(videoTitle: string, t: Translate): string {
  // « CRAZY -Japanese ver.- » n'a sa parenthèse qu'une fois mis en forme.
  const [variant] = [videoTitle, displaySongTitle(videoTitle)].flatMap(
    (title) => title.match(VARIANT_PAREN_RE)?.at(-1) ?? [],
  )
  if (variant) return variant.slice(1, -1).trim()
  if (/\b(performance|dance|choreography)\b/i.test(videoTitle)) return t('Performance video')
  if (/\bspecial\b/i.test(videoTitle)) return t('Special video')
  if (/\bteaser\b/i.test(videoTitle)) return t('Teaser')
  return t('Alternate version')
}

/** À côté du titre d'une vidéo : « Clip », ou ce qu'elle est d'autre. */
export function videoLabel(
  { title, mv_kind }: { title: string; mv_kind: string | null },
  t: Translate,
): string {
  const version = mv_kind && mv_kind !== 'main' && versionLabel(title, t)
  // « CRAZY (Japanese ver.) » le dit déjà.
  return version && !displaySongTitle(title).includes(version) ? version : t('MV')
}
