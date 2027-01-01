import { kstDayKey } from '@/lib/events/date'
import { creditOf } from '@/lib/events/listen'
import { daysApart, sameTitle, type ShownDisc } from './merge'

/** Deux sources datent le même disque à trois jours près. */
const SAME_DISC_DAYS = 3

/** Sa page chez nous, pour les disques qui en ont une : titres, teasers, clips, victoires. */
export function withComebacks(
  discs: readonly ShownDisc[],
  releases: readonly { slug: string | null; title: string; start_at: string }[],
  groupName: string,
): ShownDisc[] {
  const pages = new Map<string, { slug: string; apart: number }>()
  for (const { slug, title, start_at } of releases) {
    const { album } = creditOf({ title, groupName })
    const day = kstDayKey(start_at)
    // « Superstar », le single, puis « Superstar », l'EP : à chacun le plus proche.
    const [disc] = discs
      .filter((one) => sameTitle(one, { title: album }))
      .map(({ key, released_on }) => ({ key, apart: daysApart(released_on, day) }))
      .filter(({ apart }) => apart <= SAME_DISC_DAYS)
      .sort((a, b) => a.apart - b.apart)
    const known = disc && pages.get(disc.key)
    if (slug && disc && (!known || disc.apart < known.apart))
      pages.set(disc.key, { slug, apart: disc.apart })
  }
  return discs.map((disc) => ({ ...disc, comeback: pages.get(disc.key)?.slug ?? null }))
}
