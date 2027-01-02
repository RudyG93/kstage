import { mentionsArtist, normalize, withoutSong } from '@/lib/scrapers/group-match'

// « aespa GISELLE 'Love Riot' MV » : le clip est rangé chez aespa, mais c'est Giselle qui chante.

export interface Singer {
  stage_name: string
  other_names: readonly string[] | null
}

/** Ce qui suit parle de la vidéo : « M/V | Film by Donghwa », « Performance Video Ι BIC 직캠 ». */
const ABOUT_THE_VIDEO =
  /(?<=[^\s([【].*)\s*[[(【]?(?:(?:official|special|performance|dance|music|lyric|concept)\b.*|m\/?v\b.*)$/i
const GUESTS = /\s*[([]?\s*(?:feat|ft|prod|with)\b.*$/i
/** « (HANNI ver.) » est une version du clip de NewJeans, « (KUN Remix) » un remix de WayV. */
const VERSION = /\([^()]*\b(?:ver|version|remix|mix|cam)\b[^()]*\)/gi
/** « (BELLE Solo) », « (Bang Chan, Hyunjin) », « (by NaKyoung, Mayu) », « (SKINZ Dael x Yull) ». */
const PARENS = /\(\s*(?:by\s+)?([^()]+?)(?:\s+solo)?\s*\)/gi
const BETWEEN_NAMES = /\s*[,&]\s*|\s+x\s+/i
/** « 정한X조슈아 » : deux noms, collés par un X. */
const GLUED = /(?<=[가-힣])[x×](?=[가-힣])/gi
/** « 세븐틴(SEVENTEEN)-아낀다 », « 온앤오프 (ONF)_My Name Is » : la chanson commence après. */
const SONG_AFTER = /\s+[-–—_|]\s+|(?<=[)\]])[-_]/

/** Ce qui nomme l'artiste : tout, sauf la chanson et la vidéo. */
function creditIn(title: string): string {
  const unsung = withoutSong(title)
  const signed = unsung === title ? title.split(SONG_AFTER)[0] : unsung
  return signed
    .replace(VERSION, ' ')
    .replace(ABOUT_THE_VIDEO, '')
    .replace(GUESTS, '')
    .replace(GLUED, ' x ')
}

/**
 * Un nom court ne vaut qu'écrit tel quel : « I.N » n'est pas le « in » de « Stray Kids in JAPAN ».
 * Les autres se reconnaissent aussi en morceaux : « LEE DAE HWI » pour Daehwi.
 */
function says(text: string, name: string): boolean {
  const asWritten = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return (
    new RegExp(`(?<![\\p{L}\\p{N}])${asWritten}(?![\\p{L}\\p{N}])`, 'iu').test(text) ||
    // « MAMAMOO+ », sans son signe, serait MAMAMOO.
    (normalize(name).length > 3 && !name.endsWith('+') && mentionsArtist(text, name))
  )
}

const namesOf = ({ stage_name, other_names }: Singer) => [stage_name, ...(other_names ?? [])]
const isSameName = (a: string, b: string) =>
  normalize(a) === normalize(b) && a.endsWith('+') === b.endsWith('+')
const named = (everyone: readonly Singer[], text: string) =>
  everyone.find((one) => namesOf(one).some((name) => isSameName(name, text)))

/** La sous-unité ou les membres qui signent ce clip, ou `null` quand c'est le groupe. */
export function clipSingers(
  title: string,
  members: readonly Singer[],
  units: readonly Singer[] = [],
): string | null {
  const credit = creditIn(title)
  // « EXO-CBX (첸백시) », « TREASURE - 'MOVE (T5)' ».
  const unit =
    units.find((one) => namesOf(one).some((name) => says(credit, name))) ??
    [...title.matchAll(PARENS)].map(([, inner]) => named(units, inner)).find(Boolean)
  if (unit) return unit.stage_name

  const exactly = (text: string) => named(members, text)
  // Dans l'ordre où YouTube les cite : « MICHI X NAHYUN ».
  const place = (text: string, member: Singer) =>
    Math.min(
      ...namesOf(member).map((name) => {
        const at = normalize(text).indexOf(normalize(name))
        return at === -1 ? text.length : at
      }),
    )
  const saidIn = (text: string) =>
    members
      .filter((member) => namesOf(member).some((name) => says(text, name)))
      .sort((a, b) => place(text, a) - place(text, b))

  for (const [, inner] of title.matchAll(PARENS)) {
    const names = inner.split(BETWEEN_NAMES)
    const singers = names.map(exactly)
    if (singers.every((one) => one !== undefined)) return listOf(singers, members)
    // « OMEGA X (재한, 태동, XEN) » : deux d'entre eux nous échappent, n'en nommer qu'un serait faux.
    if (singers.some(Boolean) && !names.every((name) => saidIn(name).length > 0)) return null
  }
  return listOf(saidIn(credit), members)
}

function listOf(singers: readonly Singer[], everyone: readonly Singer[]): string | null {
  const names = [...new Set(singers.map(({ stage_name }) => stage_name))]
  if (names.length === 0 || names.length === everyone.length) return null
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} & ${names.at(-1)}`
}
