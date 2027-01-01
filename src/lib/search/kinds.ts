import { normalize } from '@/lib/scrapers/group-match'
import { countryCalled } from './countries'

/** Ce que la saisie demande, quand elle le dit : « concert tokyo », « twice comeback », « aespa mv ». */
type Kind = 'concert' | 'release' | 'mv'

// Dans les sept langues du site.
const WORDS: Record<Kind, string> = {
  concert:
    'concert concerts tour tours tournée ticket tickets billet billets concierto conciertos gira entradas turnê ingressos konser tur tiket 콘서트 투어 티켓 공연 コンサート ツアー ライブ チケット',
  release:
    'comeback comebacks album albums release releases sortie sorties lanzamiento lanzamientos lançamento lançamentos rilisan 컴백 앨범 カムバック アルバム',
  mv: 'mv mvs m/v clip clips vidéo vidéos video videos klip videoclipe 뮤비 뮤직비디오',
}
const KIND_OF = new Map(
  Object.entries(WORDS).flatMap(([kind, words]) =>
    words.split(' ').map((word) => [normalize(word), kind as Kind] as const),
  ),
)

/** « stray kids world tour 2027 », « concert in japan » : ce qui relie les mots, sans rien nommer. */
const LINKS = new Set(
  'world asia mondiale mundial date dates official next prochain prochaine prochains in at of the for à au aux en de des du la le les el los di no da do'
    .split(' ')
    .map(normalize),
)
/** « of » ne dit rien d'un concert, mais « Kiss of Life » est un nom : à n'ôter qu'une fois le nom lu. */
export const withoutLinks = (words: readonly string[]) =>
  words.filter((word) => !LINKS.has(normalize(word)) && !/^20\d\d$/.test(word))

export interface Asked {
  kind: Kind
  /** La saisie, sans le mot qui dit la sorte, ni le pays. */
  rest: string
  /** « concert japon » : le pays tel que nos concerts le nomment, « Japan ». */
  country?: string
}

/** `null` : la saisie ne dit pas ce qu'elle cherche, ou ne dit que ça. */
export function askedKind(query: string): Asked | null {
  const words = query.split(/\s+/).filter(Boolean)
  const kind = words.map((word) => KIND_OF.get(normalize(word))).find(Boolean)
  const others = words.filter((word) => !KIND_OF.has(normalize(word)))
  if (!kind || withoutLinks(others).length === 0) return null

  // Un pays, même en plusieurs mots, où qu'il soit : « concert corée du sud ateez ».
  for (let size = kind === 'concert' ? others.length : 0; size > 0; size--) {
    for (let from = 0; from + size <= others.length; from++) {
      const country = countryCalled(others.slice(from, from + size).join(' '))
      if (!country) continue
      const rest = others.toSpliced(from, size)
      return { kind, rest: withoutLinks(rest).length > 0 ? rest.join(' ') : '', country }
    }
  }
  return { kind, rest: others.join(' ') }
}
