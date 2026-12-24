import { names } from '@/lib/images/portraits'
import { compact, nameKeys } from '@/lib/members/names'

// Des images à proposer pour un portrait. Un robot qui choisirait seul se
// tromperait deux fois sur trois (photo de groupe, titre, décor) ; un œil, jamais.

export interface PortraitPick {
  videoId: string
  title: string
  /** 0 : la vignette. 1 à 3 : trois images que YouTube extrait de la vidéo. */
  frame: 0 | 1 | 2 | 3
}

const MAX_VIDEOS = 5
/** Une présentation, un portrait filmé ou une reprise en solo montre mieux un visage. */
const CLOSE_UP =
  /trailer|teaser|profile|film|concept|cover|playlist|focus|fancam|birthday|vlog|프로필|직캠/i

const wordsOf = (title: string) =>
  title
    .split(/[^\p{L}\p{N}]+/u)
    .map(compact)
    .filter(Boolean)

interface NamedMember {
  id: string
  stage_name: string
  real_name: string | null
}

/** Pour chaque artiste du groupe, les vidéos qui le nomment, lui seul de préférence. */
export function picksFor(
  members: readonly NamedMember[],
  videos: readonly { videoId: string; title: string }[],
): Record<string, PortraitPick[]> {
  const keys = new Map(members.map((m) => [m.id, nameKeys(m.stage_name, m.real_name)]))
  const named = videos.map((video) => {
    const words = wordsOf(video.title)
    return { video, who: members.filter((m) => names(words, keys.get(m.id)!)).map((m) => m.id) }
  })
  return Object.fromEntries(
    members.map(({ id }) => {
      const rank = ({ video, who }: (typeof named)[number]) =>
        (who.length === 1 ? 2 : 0) + (CLOSE_UP.test(video.title) ? 1 : 0)
      const best = named
        .filter(({ who }) => who.includes(id))
        .sort((a, b) => rank(b) - rank(a))
        .slice(0, MAX_VIDEOS)
      return [
        id,
        best.flatMap(({ video: { videoId, title } }) =>
          ([1, 2, 3, 0] as const).map((frame) => ({ videoId, title, frame })),
        ),
      ]
    }),
  )
}

/** Une chaîne fermée ne prive pas des autres. Toutes muettes, c'est une panne : on le dit. */
export async function whatAnswers<T>(readings: readonly Promise<T[]>[]): Promise<T[]> {
  const results = await Promise.allSettled(readings)
  const failed = results.filter((result) => result.status === 'rejected')
  if (failed.length > 0 && failed.length === results.length) throw failed[0].reason
  return results.flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
}

/** Petite pour choisir ; grande, avec son repli, pour recadrer. */
export function pickImages({ videoId, frame }: PortraitPick): { small: string; large: string[] } {
  const base = `https://i.ytimg.com/vi/${videoId}/`
  const file = (size: string) => `${base}${size}${frame === 0 ? 'default' : frame}.jpg`
  return { small: file('mq'), large: [file('maxres'), file('hq')] }
}
