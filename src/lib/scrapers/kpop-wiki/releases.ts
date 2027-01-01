import { daysApart } from '@/lib/discs/merge'
import { kstDayKey } from '@/lib/events/date'
import { normalize } from '../group-match'
import { isNamed, type WikiArtist } from './disc-pages'
import { SAME_RELEASE_DAYS, type OurRelease } from './release-match'
import type { ReleasePage } from './release-page'

export interface NewRelease {
  artist: WikiArtist
  title: string
  page: ReleasePage
}

const MEMBER = /^(.+?)\s*\(([^)]+)\)$/
const UNIT = /\s+[x×&]\s+/i

/**
 * À qui va une sortie signée ainsi. Un membre sans page chez nous : chez son groupe, tant qu'il en
 * fait partie. « Jeonghan X Joshua » : chez celui des deux.
 */
function ownerOf(credit: string, artists: readonly WikiArtist[]): WikiArtist | undefined {
  const own =
    artists.find(({ wikiPage }) => wikiPage === credit) ??
    artists.find((artist) => isNamed(credit, artist))
  if (own) return own

  const [, name, group] = MEMBER.exec(credit) ?? []
  const singers = name ? [name] : credit.split(UNIT)
  if (!name && singers.length < 2) return undefined
  return artists.find(
    (artist) =>
      (!group || isNamed(group, artist)) &&
      singers.every((singer) =>
        artist.members.some((member) => normalize(member) === normalize(singer)),
      ),
  )
}

/** Son titre chez cet artiste : « Dang » chez Hyunjin, « Hyunjin – Dang » chez Stray Kids. */
export function titleAt(artist: WikiArtist, { name, artists: credits }: ReleasePage): string {
  if (credits.some((credit) => isNamed(credit, artist))) return name
  const member = credits
    .map((credit) => MEMBER.exec(credit))
    .find((credit) => credit && isNamed(credit[2], artist))
  return `${member?.[1] ?? credits[0]} – ${name}`
}

/**
 * Les sorties du wiki que le calendrier n'a pas. La moitié de ses pages naissent le jour même ou
 * après : « On My Way » de Jihyo, « ALL IN » d'ITZY n'étaient jamais entrés, faute d'annonce.
 *
 * `ours` : les nôtres, par artiste, avec la page qu'on leur a reconnue.
 */
export function newReleases(
  pages: readonly ReleasePage[],
  artists: readonly WikiArtist[],
  ours: ReadonlyMap<string, readonly { release: OurRelease; page: ReleasePage | null }[]>,
): NewRelease[] {
  const owners = new Map<string, ReturnType<typeof ownerOf>>()
  const find = (credit: string) => {
    if (!owners.has(credit)) owners.set(credit, ownerOf(credit, artists))
    return owners.get(credit)
  }
  const found: NewRelease[] = []
  for (const page of pages) {
    if (page.isVariant) continue
    const taken = new Set<string>()
    for (const artist of page.artists.map(find)) {
      if (!artist || taken.has(artist.id)) continue
      taken.add(artist.id)
      const isKnown = (ours.get(artist.id) ?? []).some(
        ({ release, page: own }) =>
          own === page ||
          // Une des nôtres dont on n'a pas trouvé la page : c'est peut-être celle-ci.
          (!own && daysApart(kstDayKey(release.start_at), page.day) <= SAME_RELEASE_DAYS),
      )
      if (!isKnown) found.push({ artist, title: titleAt(artist, page), page })
    }
  }
  return found
}
