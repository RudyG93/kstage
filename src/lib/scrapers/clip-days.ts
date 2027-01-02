import type { DiscographyScan } from './fandom-discography'
import { isSecondaryVideo } from './is-official-mv'
import { songTitleKey } from './song-key'

/**
 * Le vrai jour d'un clip remis en ligne. Sa date est celle de la vidéo, et FNC a republié 24 clips
 * de FTISLAND le 15 mai 2017 : dix ans de chansons tenaient sur ce jour-là, et SHINee avait débuté
 * en 2011 (2027-01-02). Pur.
 */

const DAY_MS = 86_400_000
/** En deçà, c'est un clip sorti après son disque. */
const REPUBLISHED_DAYS = 300
/** Une chaîne remise à neuf : plusieurs clips, en quelques jours. */
const BATCH_SIZE = 3
const BATCH_DAYS = 3
/** Tourné plus tard, pour les fans, sur une chanson connue. */
const MADE_LATER = /\b(?:special|self(?:ie)?|live)\b/i
/** « WOW (JPN ver.) » : sortie deux ans après « WOW », et le wiki ne le dit que sur sa page. */
const TRANSLATED = /\b(?:jpn?|japanese|kr|korean|cn|chinese|eng|english)\.?\s+ver/i

interface Clip {
  id: string
  title: string
  start_at: string
  source_url: string | null
}
export interface RepublishedClip extends Clip {
  /** Le jour du disque. */
  day: string
}

/** 18 h à Séoul : le même jour à Paris comme à New York. */
export const releaseHour = (day: string) => `${day}T09:00:00.000Z`

/**
 * Le wiki cite souvent la vidéo sur la page du disque : c'est sûr. Sinon la chanson ne suffit que
 * si l'artiste a republié plusieurs clips à la fois : ATEEZ a tourné un second clip pour
 * « THANK U », sept ans après.
 */
export function republishedClips(
  clips: readonly Clip[],
  { days, songs }: Pick<DiscographyScan, 'days' | 'songs'>,
  artist: string,
): RepublishedClip[] {
  const late = clips.flatMap((clip) => {
    if (MADE_LATER.test(clip.title) || isSecondaryVideo(clip.title)) return []
    const cited = days.get(/[?&]v=([\w-]{11})/.exec(clip.source_url ?? '')?.[1] ?? '')
    const byName = TRANSLATED.test(clip.title)
      ? undefined
      : songs.get(songTitleKey(clip.title, artist))
    const day = cited ?? byName
    if (!day) return []
    const wait = (Date.parse(clip.start_at) - Date.parse(releaseHour(day))) / DAY_MS
    return wait > REPUBLISHED_DAYS ? [{ ...clip, day, isCited: cited !== undefined }] : []
  })
  const isNear = (a: Clip, b: Clip) =>
    Math.abs(Date.parse(a.start_at) - Date.parse(b.start_at)) <= BATCH_DAYS * DAY_MS
  return late.flatMap(({ isCited, ...clip }) =>
    isCited || late.filter((other) => isNear(clip, other)).length >= BATCH_SIZE ? [clip] : [],
  )
}
