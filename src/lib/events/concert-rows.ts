import type { Locale } from '@/lib/i18n/config'
import { countryName } from '@/lib/i18n/country'
import { mapsUrl, type Concert } from './concerts'
import { dayRange, formatKst } from './date'
import { groupHref } from './href'

/**
 * Un concert prêt à afficher. Calculé sur le serveur : le navigateur reçoit du texte,
 * pas de quoi refaire les dates et les noms de pays de 371 lignes.
 */
export interface ConcertRow {
  id: string
  /** « 1–2 janv. » */
  days: string
  /** « ven. » */
  weekday: string
  /** Le plus souvent un seul. */
  artists: { name: string; href: string; image: string | null }[]
  tour: string
  city: string | null
  /** Vide pour « Singapour, Singapour » : une fois suffit. */
  country: string | null
  venue: string | null
  map: string | null
  ticketUrl: string | null
  sourceUrl: string | null
}

/** « Tokyo — Zero to All » → « Zero to All » : la ville a déjà sa place dans la ligne. */
function tourOf({ title, city }: Concert): string {
  const prefix = `${city} — `
  return title.startsWith(prefix) ? title.slice(prefix.length) : title
}

export function toConcertRows(concerts: readonly Concert[], locale: Locale): ConcertRow[] {
  // Un seul objet par artiste, et par pays une seule traduction : ils reviennent sans cesse.
  const artists = new Map<string, ConcertRow['artists'][number]>()
  const countries = new Map<string, string>()
  return concerts.map((concert) => {
    const { acts, city, country } = concert
    const playing = acts.map((act) => {
      const href = `${groupHref(act)}#tour-dates`
      const artist = artists.get(href) ?? { name: act.name, href, image: act.image_url }
      artists.set(href, artist)
      return artist
    })
    if (country && !countries.has(country)) countries.set(country, countryName(country, locale))
    return {
      id: concert.id,
      days: dayRange(concert.start_at, concert.end_at, locale),
      weekday: formatKst(concert.start_at, locale, { weekday: 'short' }),
      artists: playing,
      tour: tourOf(concert),
      city,
      country: country && country !== city ? countries.get(country)! : null,
      venue: concert.venue,
      map: mapsUrl(concert),
      ticketUrl: concert.ticket_url,
      sourceUrl: concert.ticket_url ? null : concert.source_url,
    }
  })
}

export interface ConcertMonth {
  /** « janvier 2027 » */
  label: string
  rows: ConcertRow[]
}

export function toConcertMonths(concerts: readonly Concert[], locale: Locale): ConcertMonth[] {
  const rows = toConcertRows(concerts, locale)
  const months = Map.groupBy(rows.keys(), (i) =>
    formatKst(concerts[i].start_at, locale, { month: 'long', year: 'numeric' }),
  )
  return [...months].map(([label, places]) => ({ label, rows: places.map((i) => rows[i]) }))
}
