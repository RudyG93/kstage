import { daysApart } from '@/lib/discs/merge'
import { kstDayKey } from '@/lib/events/date'
import { normalize } from '../group-match'
import { isNamed, type WikiArtist } from './disc-pages'
import { SAME_RELEASE_DAYS, type OurRelease } from './release-match'
import type { ReleasePage } from './release-page'

export interface NewRelease {
  artist: WikiArtist
  /** « Hyunjin – Dang » quand elle est rangée chez son groupe. */
  title: string
  page: ReleasePage
}

const MEMBER = /^(.+?)\s*\(([^)]+)\)$/
const UNIT = /\s+[x×&]\s+/i

interface Owner {
  artist: WikiArtist
  /** Le membre ou la sous-unité qui signe, quand sa sortie est rangée chez son groupe. */
  singer: string | null
}

/**
 * À qui va une sortie signée ainsi. Un membre sans page chez nous : chez son groupe, tant qu'il en
 * fait partie. « Renjun », sans parenthèse, est la page que cite NCT DREAM.
 */
function ownerOf(credit: string, artists: readonly WikiArtist[]): Owner | undefined {
  const own =
    artists.find(({ wikiPage }) => wikiPage === credit) ??
    artists.find((artist) => isNamed(credit, artist))
  const main = own?.unitOf && artists.find(({ id }) => id === own.unitOf)
  if (main) return { artist: main, singer: own.names[0] }
  if (own) return { artist: own, singer: null }

  const [, name, group] = MEMBER.exec(credit) ?? []
  // « Jeonghan X Joshua » : chez celui des deux.
  const singers = name ? [name] : credit.split(UNIT)
  const home =
    artists.find(({ members }) => members.some(({ wikiPage }) => wikiPage === credit)) ??
    artists.find(
      (artist) =>
        (group ? isNamed(group, artist) : singers.length > 1) &&
        singers.every((singer) =>
          artist.members.some((member) => normalize(member.name) === normalize(singer)),
        ),
    )
  return home && { artist: home, singer: name ?? credit }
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
  const owners = new Map<string, Owner | undefined>()
  const find = (credit: string) => {
    if (!owners.has(credit)) owners.set(credit, ownerOf(credit, artists))
    return owners.get(credit)
  }
  const found: NewRelease[] = []
  for (const page of pages) {
    if (page.isVariant) continue
    const taken = new Set<string>()
    for (const owner of page.artists.map(find)) {
      if (!owner || taken.has(owner.artist.id)) continue
      const { artist, singer } = owner
      taken.add(artist.id)
      const isKnown = (ours.get(artist.id) ?? []).some(
        ({ release, page: own }) =>
          own === page ||
          // Une des nôtres dont on n'a pas trouvé la page : c'est peut-être celle-ci.
          (!own && daysApart(kstDayKey(release.start_at), page.day) <= SAME_RELEASE_DAYS),
      )
      const title = singer ? `${singer} – ${page.name}` : page.name
      if (!isKnown) found.push({ artist, title, page })
    }
  }
  return found
}
