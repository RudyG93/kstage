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
  // L'année ne trie rien : tous nos concerts sont à venir, et leur titre ne la dit pas.
  const rest = words.filter((word) => !KIND_OF.has(normalize(word)) && !/^20\d\d$/.test(word))
  if (!kind || rest.length === 0) return null
  if (kind !== 'concert') return { kind, rest: rest.join(' ') }

  // Un pays, même en plusieurs mots, où qu'il soit : « concert corée du sud ateez ».
  for (let size = rest.length; size > 0; size--) {
    for (let from = 0; from + size <= rest.length; from++) {
      const country = countryCalled(rest.slice(from, from + size).join(' '))
      if (country) return { kind, rest: rest.toSpliced(from, size).join(' '), country }
    }
  }
  return { kind, rest: rest.join(' ') }
}
