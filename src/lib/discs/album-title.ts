import type { DiscKind } from './merge'

// Apple écrit « The 2nd Mini Album 'Overdose' - EP ». Règles mises au point sur les
// titres de 220 artistes (2026-12-27).

/** Une déclinaison d'un disque, pas un disque : remix, version accélérée, live, série télé…
 * « GO LIVE », de Stray Kids, est un vrai album, et « Live My Life », de HEARTSTEEL, une chanson. */
const DERIVED =
  /\b(?:remix+(?:es|ed)?|re:works|sped[ -]?up|slowed|instrum\w*|inst|voice memo|only audio|tv size|karaoke|a ?capp?ella|(?<!\bgo )live(?! (?:my|your|our|it|like|for|forever|without)\b)|tour|concert|soundtrack|ost|apple music session|extended|holiday|commentary)\b/i
const RECUT =
  /[([][^()[\]]*\b(?:edit|mix|video|side\s*[ab]|packages?)\b[^()[\]]*[)\]]|\((?:_|\+\d+db\))/i
const FROM_A_SHOW = /[([](?:music )?from\b/i

/** Une édition du même disque : autre langue, numéro spécial, anniversaire. */
const EDITION =
  /[([][^()[\]]*\b(?:ver|version|edition)\b[^()[\]]*[)\]]|\b(?:korean|japanese|english|chinese|spanish|thai|jpn?|orchestra)\s+ver(?:sion)?\b|\banniversary\b/i
/** « Regret of the Times (2024 aespa Remake Version) » : une reprise, donc un disque à elle. */
const REMAKE = /\bremake\b/i

const isDerived = (name: string) => DERIVED.test(name) || RECUT.test(name) || FROM_A_SHOW.test(name)

export const isVariant = (name: string) =>
  isDerived(name) || (EDITION.test(name) && !REMAKE.test(name))

/**
 * Le titre de l'original, si ce nom n'en est qu'une édition. À garder quand l'original
 * n'est pas en vente : Apple n'a « Girls », d'aespa, qu'en « Apple Music Edition ».
 */
export function originalOf(name: string): string | null {
  if (!isVariant(name) || isDerived(name) || albumKind(name) === 'single') return null
  return albumTitle(
    name
      .replace(SUFFIX, '')
      .replace(/\s*[([][^()[\]]*\b(?:ver|version|edition)\b[^()[\]]*[)\]]/gi, '')
      .replace(/\s*-\s*[^-]*\b(?:ver|version|edition)\b\.?\s*-?\s*$/i, ''),
  )
}

/** « EP.2 » est un numéro de chapitre, pas un format. */
const DESCRIBES = /\b(?:album|repackage|single|ep(?!\.))\b/i
const SUFFIX = /\s?- (EP|Single)$/

/** Album, EP ou single : Apple le met au bout du nom, ou ne le dit que dans le titre. */
export function albumKind(name: string): DiscKind {
  const suffix = SUFFIX.exec(name)?.[1]
  if (suffix === 'Single') return 'single'
  return suffix === 'EP' || /\bmini[ -]album\b/i.test(name) ? 'ep' : 'album'
}

/** « EXIST - The 7th Album » → « EXIST » ; « IU 5th Album 'LILAC' » → « LILAC ». */
export function albumTitle(name: string): string {
  const bare = name
    .replace(SUFFIX, '')
    .replace(/ - SM STATION$/i, '')
    .replace(/\s*\(Apple Music Edition\)/i, '')
    .replace(/\s+-$/, '')
    .trim()

  const dash = /^(.+?)\s+[-–—]\s+(.+)$/.exec(bare)
  if (dash && DESCRIBES.test(dash[2])) return dash[1].trim()

  // L'apostrophe de « Girls' Generation » n'ouvre pas un titre : il faut un espace avant.
  const quoted = /(?:^|\s)[‘'“"「『[<](.+)[’'”"」』\]>]/.exec(bare)
  const around = quoted ? bare.replace(quoted[0], ' ') : ''
  if (quoted && DESCRIBES.test(around) && !EDITION.test(quoted[0])) {
    return quoted[1].trim() + (/\brepackage\b/i.test(around) ? ' (Repackage)' : '')
  }

  const plain = bare
    .replace(/\s*[([][^()[\]]*\b(?:album|\d(?:st|nd|rd|th) ep)\b[^()[\]]*[)\]]/i, '')
    .replace(/^[^()[\]]*\b\d+(?:st|nd|rd|th)\s+(?:\w+\s+){0,2}(?:album|single|ep)\b[\s:–—-]*/i, '')
    .replace(/\s+EP$/, '')
    .replace(/^\((.+)\)$/, '$1')
    .trim()
  return plain || bare
}
