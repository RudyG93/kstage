import type { DiscKind } from './merge'

// Apple écrit « The 2nd Mini Album 'Overdose' - EP ». Règles mises au point sur les
// titres de 220 artistes (2026-12-27).

/** Une déclinaison d'un disque, pas un disque : remix, version accélérée, live, série télé… */
const VARIANT =
  /\b(?:remix+(?:es|ed)?|re:works|sped[ -]?up|slowed|instrum\w*|inst|voice memo|only audio|tv size|karaoke|acapella|live|tour|concert|soundtrack|ost|apple music (?:edition|session)|anniversary|extended|holiday|commentary)\b/i
const VERSION =
  /[([][^()[\]]*\b(?:ver|version|edition|edit|mix|side\s*[ab])\b[^()[\]]*[)\]]|\b(?:korean|japanese|english|chinese|spanish|thai|jpn?|orchestra)\s+ver(?:sion)?\b|\((?:_|\+\d+db\))/i
const FROM_A_SHOW = /[([](?:music )?from\b/i

export const isVariant = (name: string) =>
  VARIANT.test(name) || VERSION.test(name) || FROM_A_SHOW.test(name)

/** « EP.2 » est un numéro de chapitre, pas un format. */
const DESCRIBES = /\b(?:album|repackage|single|ep(?!\.))\b/i
const SUFFIX = / - (EP|Single)$/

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
    .trim()

  const dash = /^(.+?)\s+[-–—]\s+(.+)$/.exec(bare)
  if (dash && DESCRIBES.test(dash[2])) return dash[1].trim()

  // L'apostrophe de « Girls' Generation » n'ouvre pas un titre : il faut un espace avant.
  const quoted = /(?:^|\s)[‘'“"「『[<](.+)[’'”"」』\]>]/.exec(bare)
  const around = quoted ? bare.replace(quoted[0], ' ') : ''
  if (quoted && DESCRIBES.test(around)) {
    return quoted[1].trim() + (/\brepackage\b/i.test(around) ? ' (Repackage)' : '')
  }

  const plain = bare
    .replace(/\s*[([][^()[\]]*\balbum\b[^()[\]]*[)\]]/i, '')
    .replace(/^.*\b\d+(?:st|nd|rd|th)\s+(?:\w+\s+){0,2}(?:album|single|ep)\b[\s:–—-]*/i, '')
    .replace(/\s+EP$/, '')
    .replace(/^\((.+)\)$/, '$1')
    .trim()
  return plain || bare
}
