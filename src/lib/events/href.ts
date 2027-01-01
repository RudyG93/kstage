/**
 * Destination d'une carte d'event selon son type. Règle clé : on ne renvoie
 * JAMAIS vers une source scrapée / site concurrent (kpopofficial, carrd…).
 *
 * - `mv` (+ slug) → page article interne `/mv/[slug]`.
 * - `music_show` → page ÉPISODE interne `/show/[show]/[day]`
 *   (la vidéo YouTube du passage reste accessible DANS la page épisode) ; repli stage_url YouTube
 *   puis page du groupe pour un show inconnu du descripteur.
 * - `concert` → bloc « Tour dates » de la page du groupe.
 * - `anniversary` → page du membre fêté.
 * - `release` (+ slug) → sa page `/comeback/[slug]`. Une annonce du jour n'a pas encore
 *   d'adresse : page du groupe.
 * - `live` / `other` → page du groupe.
 */
import { kstDayKey } from './date'
import { SHOW_ID_BY_TITLE } from '@/lib/scrapers/music-shows/types'

const YOUTUBE_RE = /^https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i

/** `/show/inkigayo/2026-07-19` — page épisode d'un music show connu, sinon null. */
export function episodeHref(event: {
  title?: string | null
  start_at?: string | null
}): string | null {
  const showId = event.title ? SHOW_ID_BY_TITLE[event.title] : undefined
  if (!showId || !event.start_at) return null
  return `/show/${showId}/${kstDayKey(event.start_at)}`
}

/** `/shows#inkigayo` — l'émission elle-même, quand cet épisode n'a pas encore de page. */
export const showHref = (title: string): string =>
  SHOW_ID_BY_TITLE[title] ? `/shows#${SHOW_ID_BY_TITLE[title]}` : '/shows'

export function eventHref(event: {
  type: string
  slug: string | null
  title?: string | null
  start_at?: string | null
  stage_url?: string | null
  groups?: LinkedGroup | null
}): string {
  if (event.type === 'mv' && event.slug) {
    return `/mv/${event.slug}`
  }
  if (event.type === 'release' && event.slug) return `/comeback/${event.slug}`
  if (event.type === 'music_show') {
    const episode = episodeHref(event)
    if (episode) return episode
    if (event.stage_url && YOUTUBE_RE.test(event.stage_url)) return event.stage_url
  }
  if (event.type === 'anniversary' && event.slug) return `/artists/${event.slug}`
  const href = event.groups ? groupHref(event.groups) : '/groups'
  return event.type === 'concert' ? `${href}#tour-dates` : href
}

/** Un href externe (http[s]) doit s'ouvrir dans un nouvel onglet. */
export function isExternalHref(href: string): boolean {
  return /^https?:\/\//.test(href)
}

/** `artist_slug` obligatoire, même `null` : une lecture qui l'oublie ne compile pas. */
export interface LinkedGroup {
  slug: string
  artist_slug: string | null
}

/**
 * Href canonique d'un GROUPE. Un groupe solo n'a pas de page groupe :
 * `/groups/<slug>` répond 307 vers `/artists/<artist_slug>`. Tout lien interne
 * doit désigner la page finale — sinon on paie un aller-retour au clic, et un
 * crawler suit une redirection pour rien. Le slug de l'artiste n'est pas
 * déductible de celui du groupe (9 des 38 solistes diffèrent), d'où la colonne
 * dénormalisée `groups.artist_slug` (migration 0068).
 */
export function groupHref(group: LinkedGroup): string {
  return group.artist_slug ? `/artists/${group.artist_slug}` : `/groups/${group.slug}`
}
