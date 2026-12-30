/**
 * KOPIS donne les vrais noms en coréen (« 박민균 »), nos fiches en lettres latines
 * (« Park Minkyun »). Les voyelles s'écrivent de dix façons : on compare le
 * squelette des consonnes du prénom, « m n k n » des deux côtés.
 */
const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const INITIAL_SOUNDS = 'k k n t t l m p p s s - c c c k t p h'.split(' ')
/** Les 28 finales, dans l'ordre Unicode ; la première est « aucune ». */
const FINAL_SOUNDS = '- k k k n n n t l k m l l l p l m p p t t n t t k t p t'.split(' ')
const HANGUL_BASE = 0xac00

/** Prénom seul : le nom de famille s'écrit Lee, Yi ou Rhee pour le même « 이 ». */
function givenHangul(name: string): string {
  const words = name.split(/\s+/)
  if (words.length > 1) return words.at(-1)!
  // « 차훈 » a deux syllabes, « 이승협 » trois : la première est la famille.
  return name.length > 1 ? name.slice(1) : name
}

function hangulSkeleton(text: string): string {
  let skeleton = ''
  for (const char of text) {
    const index = char.charCodeAt(0) - HANGUL_BASE
    if (index < 0 || index >= INITIALS.length * 21 * 28) continue
    skeleton += INITIAL_SOUNDS[Math.floor(index / 588)] + FINAL_SOUNDS[index % 28]
  }
  return squeeze(skeleton.replaceAll('-', ''))
}

function latinSkeleton(text: string): string {
  const sounds = text
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .replace(/ng/g, 'n')
    .replace(/sh/g, 's')
    .replace(/ch|j|z/g, 'c')
    .replace(/g|q/g, 'k')
    .replace(/d/g, 't')
    .replace(/b|f|v/g, 'p')
    .replace(/r/g, 'l')
    .replace(/[aeiouwyx]/g, '')
  return squeeze(sounds)
}

/** « ss », « kk » : une seule consonne à l'oreille, une ou deux à l'écrit. */
const squeeze = (skeleton: string) => skeleton.replace(/(.)\1+/g, '$1')

/**
 * « 이 » n'est pas la famille de « Jeong Jinsol ». Les mots du nom sont tous essayés : « Matthew
 * Kim » finit par la sienne. Un doute vaut oui : 이 s'écrit Lee, 임 Lim, 오 Oh, 박 Park.
 */
export function isFamilyOf(syllable: string, realName: string): boolean {
  const heard = (skeleton: string) => skeleton.replace(/^[lnh]+|h$/g, '')
  const family = heard(hangulSkeleton(syllable))
  return realName
    .split(/\s+/)
    .some((word) => heard(latinSkeleton(word.replace(/rk$/i, 'k'))) === family)
}

/** Une consonne ne désigne personne : « 유토 » et « 대 » donneraient « t ». */
const MIN_SOUNDS = 2

/** Combien de ces interprètes sont des nôtres. `ours` : noms de scène et vrais noms. */
export function countKnown(cast: readonly string[], ours: readonly (string | null)[]): number {
  const known = new Set(
    ours.flatMap((name) => {
      // « DK » est un sigle : dit comme un prénom, il rendait « 한대규 », le DK de December.
      if (!name || !/[aeiouy]/i.test(name)) return []
      const [, ...given] = name.split(/\s+/)
      return [name, given.join('')].map(latinSkeleton)
    }),
  )
  return cast.filter((name) => {
    const skeleton = hangulSkeleton(givenHangul(name))
    return skeleton.length >= MIN_SOUNDS && known.has(skeleton)
  }).length
}
