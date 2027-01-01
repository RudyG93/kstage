import { kstDayKey } from '@/lib/events/date'
import { creditOf } from '@/lib/events/listen'
import { daysApart } from '@/lib/discs/merge'
import { isPlaceholderRelease } from '../comeback-ingest'
import { bearsName, normalize } from '../group-match'
import { wikiPageUrl } from './client'
import { isNamed, type WikiArtist } from './disc-pages'
import type { ReleasePage } from './release-page'

export interface OurRelease {
  id: string
  title: string
  start_at: string
  source_url: string | null
  apple_music_id: number | null
  apple_music_world_id: number | null
}

/** Deux sources datent la même sortie à trois jours près. */
export const SAME_RELEASE_DAYS = 3
const withoutParens = (title: string) => normalize(title.replace(/\([^)]*\)/g, ''))

/** La page du wiki qui parle de cette sortie. Pur. */
export function pageOf(
  release: OurRelease,
  artist: WikiArtist,
  pages: readonly ReleasePage[],
): ReleasePage | null {
  const named = pages.find(({ page }) => wikiPageUrl(page) === release.source_url)
  if (named) return named

  const groupName = artist.names[0]
  // « WENDY 4th Mini Album » est rangé chez Red Velvet, mais signé Wendy.
  const { artist: singer, album } = creditOf({ title: release.title, groupName })
  const day = kstDayKey(release.start_at)
  const near = pages.filter(
    (page) =>
      daysApart(page.day, day) <= SAME_RELEASE_DAYS &&
      page.artists.some((name) => isNamed(name, artist) || bearsName([singer], name)),
  )
  const numbers = [release.apple_music_id, release.apple_music_world_id]
  const title = normalize(album)
  const known =
    near.find(({ appleMusicId }) => appleMusicId !== null && numbers.includes(appleMusicId)) ??
    near.find(({ name }) => normalize(name) === title) ??
    near.find(({ name }) => withoutParens(name) === withoutParens(album) && withoutParens(name))
  if (known) return known

  // Un autre nom : « 겁쟁이 » s'y appelle « Coward », et « BEGRITZ debut » n'en a pas encore
  // chez nous. Seule sortie de cet artiste ce jour-là, single promotionnel mis à part : c'est elle.
  const sameDay = near.filter((page) => page.day === day)
  const candidates = [sameDay, sameDay.filter(({ kind }) => kind !== 'single')]
  if (isPlaceholderRelease(release.title, groupName)) candidates.push(near)
  return candidates.find((pages) => pages.length === 1)?.[0] ?? null
}
