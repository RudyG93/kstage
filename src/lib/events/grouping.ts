import { kstDayKey } from './date'
import { eventHref, isExternalHref } from './href'
import { displayEventTitle } from './title'
import type { UpcomingEvent } from './queries'
import type { Translate } from '@/lib/i18n/translate'

/** `lineup` : présent si ≥ 2 groupes fusionnés, dans un épisode ou une chanson à plusieurs.
 *  `photo_url` : portrait du membre, sur un anniversaire. */
export type GroupedUpcomingEvent = UpcomingEvent & {
  lineup?: UpcomingEvent[]
  /** Sur un clip : l'album ou le single sorti avec lui, le même jour. */
  album?: string
  photo_url?: string | null
  /** Les autres groupes qu'il concerne, par leur adresse : ceux du soliste dont il parle. */
  homes?: string[]
}

/** À qui il est : une sortie de Lee Know est aussi l'affaire de qui a choisi Stray Kids. */
export function slugsOf({ groups, homes = [] }: GroupedUpcomingEvent): string[] {
  return groups ? [groups.slug, ...homes] : homes
}

/**
 * Regroupe les music shows par épisode : un même « Music Bank » est stocké une
 * ligne PAR GROUPE du lineup (contrainte scraper) → N cartes identiques à
 * l'affichage. Clé de fusion : (title, start_at) — title vient d'un enum fixe
 * de 6 shows, l'épisode est en colonne `episode_number`, jamais dans le titre.
 *
 * Seules les lignes au href INTERNE fusionnent : avant diffusion les lignes
 * partagent la même source carrd (redondantes) ; après enrichissement
 * stage-links, chaque ligne porte SON stage YouTube par groupe (divergentes,
 * on les laisse individuelles pour ne pas détruire ces liens).
 *
 * Préserve l'ordre d'entrée (les membres d'un épisode partagent start_at, donc
 * sont contigus dans une liste triée). Représentant = 1ʳᵉ occurrence ;
 * `episode_number` = premier non-null du lineup ; `lineup` absent si singleton
 * (rendu strictement identique à aujourd'hui).
 */
/**
 * Dédup préalable, conservée en défense en profondeur : la cause racine des
 * doublons DB (l'enrichissement stage-links mutait source_url, partie de la
 * clé d'idempotence du scraper) est corrigée depuis la migration 0039
 * (colonne `stage_url` dédiée + purge des paires) — cf. SCRAPING.md §3.14.
 * Si un doublon réapparaissait, on garde la row enrichie (href externe).
 */
function dedupePerGroupEpisode(events: readonly UpcomingEvent[]): UpcomingEvent[] {
  const seen = new Map<string, number>() // key → index dans out
  const out: UpcomingEvent[] = []
  for (const e of events) {
    if (e.type !== 'music_show') {
      out.push(e)
      continue
    }
    // Jour KST, pas start_at exact (fix 2026-07-12) : un time-shift du carrd
    // (15:15 → 15:20 le 11/07) faisait deux « épisodes » du même show.
    const key = `${e.group_id}|${e.title}|${kstDayKey(e.start_at)}`
    const at = seen.get(key)
    if (at === undefined) {
      seen.set(key, out.length)
      out.push(e)
      continue
    }
    // Doublon : préférer la row ENRICHIE (stage_url posé). Critère direct sur
    // la colonne — l'ancien test « href externe » ne discrimine plus depuis
    // que tous les music_show routent vers la page épisode.
    if (e.stage_url && !out[at].stage_url) {
      out[at] = e
    }
  }
  return out
}

/**
 * Une sortie, une ligne. L'album (jour connu, souvent sans heure) et son clip (à
 * l'heure exacte) sont le même rendez-vous : on garde le clip, qui nomme l'album.
 */
function foldReleases(events: readonly GroupedUpcomingEvent[]): GroupedUpcomingEvent[] {
  const key = (e: UpcomingEvent) => `${e.group_id}|${kstDayKey(e.start_at)}`
  const clips = new Set(events.filter((e) => e.type === 'mv').map(key))
  const albums = new Map(
    events
      .filter((e) => e.type === 'release' && clips.has(key(e)))
      .map((e) => [key(e), displayEventTitle(e.title, e.groups?.name, null, e.type)]),
  )
  return events
    .filter((e) => e.type !== 'release' || !clips.has(key(e)))
    .map((e) => {
      const album = e.type === 'mv' ? albums.get(key(e)) : undefined
      const song = displayEventTitle(e.title, e.groups?.name, null, e.type)
      return album && album.toLowerCase() !== song.toLowerCase() ? { ...e, album } : e
    })
}

/**
 * « Lowkey », de PLAVE et RIIZE : une seule chanson, rangée chez chacun. La même page à la source,
 * le même jour : ils vont ensemble, à la place du premier.
 */
export function byRelease<T extends Pick<UpcomingEvent, 'id' | 'type' | 'source_url' | 'start_at'>>(
  events: readonly T[],
): T[][] {
  const key = (e: T) =>
    e.type === 'release' && e.source_url ? `${e.source_url}|${kstDayKey(e.start_at)}` : e.id
  return [...Map.groupBy(events, key).values()]
}

const foldCollabs = (events: readonly GroupedUpcomingEvent[]): GroupedUpcomingEvent[] =>
  byRelease(events).map((lineup) => (lineup.length > 1 ? { ...lineup[0], lineup } : lineup[0]))

/** Ce que voit le visiteur : une ligne par épisode, une ligne par sortie. */
export function foldEvents(events: readonly UpcomingEvent[]): GroupedUpcomingEvent[] {
  return foldCollabs(foldReleases(foldEpisodes(events)))
}

function foldEpisodes(events: readonly UpcomingEvent[]): GroupedUpcomingEvent[] {
  const byEpisode = new Map<string, GroupedUpcomingEvent>()
  const out: GroupedUpcomingEvent[] = []

  for (const e of dedupePerGroupEpisode(events)) {
    // Depuis la page épisode, TOUTES les rows music_show
    // routent en interne — les rows à stage_url ne sortent plus du groupe
    // (leur vidéo vit dans la page épisode). L'exclusion href-externe ne garde
    // que le repli des shows inconnus du descripteur.
    if (e.type !== 'music_show' || isExternalHref(eventHref(e))) {
      out.push(e)
      continue
    }
    const key = `${e.title}|${kstDayKey(e.start_at)}`
    const existing = byEpisode.get(key)
    if (!existing) {
      const rep: GroupedUpcomingEvent = { ...e, lineup: [e] }
      byEpisode.set(key, rep)
      out.push(rep)
      continue
    }
    existing.lineup!.push(e)
    if (existing.episode_number == null && e.episode_number != null) {
      existing.episode_number = e.episode_number
    }
  }

  // Singletons : pas de lineup → comportement 100 % inchangé en aval.
  for (const rep of byEpisode.values()) {
    if (rep.lineup!.length === 1) delete rep.lineup
  }
  return out
}

/** « ATEEZ, RIIZE, izna & 2 more » — au plus `max` noms, puis le reste en
 * « & N more » (le « +N » sec faisait peu sérieux — retour Rudy 2026-07-17). */
export function lineupLabel(names: readonly string[], t: Translate, max = 3): string {
  const listed = names.slice(0, max).join(', ')
  if (names.length <= max) return listed
  return t('{names} & {n} more', { names: listed, n: names.length - max })
}

/**
 * Regroupe les events d'un même groupe côte à côte dans la liste d'un jour
 * (retour de Rudy : deux sorties Young Posse le même jour doivent se suivre).
 * L'ordre chronologique fixe la position d'ANCRAGE (premier event du groupe) ;
 * ses autres events du jour remontent juste après. Stable pour le reste.
 */
export function clusterByGroup<
  T extends { group_id?: string | null; groups?: { name: string } | null },
>(events: readonly T[]): T[] {
  const keyOf = (e: T) => e.group_id ?? e.groups?.name ?? null
  const out: T[] = []
  const done = new Set<number>()
  for (let i = 0; i < events.length; i++) {
    if (done.has(i)) continue
    out.push(events[i])
    done.add(i)
    const key = keyOf(events[i])
    if (key == null) continue
    for (let j = i + 1; j < events.length; j++) {
      if (!done.has(j) && keyOf(events[j]) === key) {
        out.push(events[j])
        done.add(j)
      }
    }
  }
  return out
}
