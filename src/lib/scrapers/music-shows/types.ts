/**
 * Types partagés par tous les scrapers music-shows (primary `live-show-updates`
 * + fallbacks par broadcaster).
 *
 * Cf. `aggregator.ts` pour la stratégie de chaînage primary → fallbacks.
 */

export type ShowId =
  'the-show' | 'show-champion' | 'm-countdown' | 'music-bank' | 'music-core' | 'inkigayo'

export interface ShowDescriptor {
  id: ShowId
  displayName: string
  /**
   * Créneau habituel, à l'heure de Séoul. Le seul endroit où cette heure s'écrit : les
   * sources sans horaire le demandent à `usualStartIso`. `weekday` : 0 = dimanche.
   * La grille officielle, quand on l'a, passe devant (`broadcast-grid.ts`).
   */
  slot: { weekday: number; hour: number; minute: number }
  /**
   * Le show diffuse-t-il TOUTES les semaines ? The Show ne le fait plus :
   * Wikipedia ne lui connaît que 4 épisodes en 2026 (#394 le 02/06, #395 le
   * 14/07, #396 le 28/07, #397 le 11/08 — numéros CONSÉCUTIFS à deux semaines
   * d'intervalle), et la chaîne @thekpop ne poste rien pour les mardis
   * intermédiaires. Sans ce drapeau, le contrôle de régularité lui inventait
   * 8 épisodes manquants (vérifié le 2026-08-21).
   */
  weekly: boolean
  // Avatar de la chaîne YouTube officielle du diffuseur (fetch channels.list
  // du 2026-07-13) : visuel des bandeaux « Lineup TBA » à la place de
  // l'initiale. Les URLs yt3.ggpht sont stables tant que la chaîne ne change
  // pas de logo — rafraîchissement manuel acceptable.
  iconUrl: string
}

export const SHOW_DESCRIPTORS: readonly ShowDescriptor[] = [
  {
    id: 'the-show',
    displayName: 'The Show',
    slot: { weekday: 2, hour: 18, minute: 0 },
    weekly: false,
    iconUrl:
      'https://yt3.ggpht.com/ak7rvwiEaaJDbiau5F_o_oV6wHqAUZwORy_-ALQyI2IEJjo_m9IAxAecX7Og1UY93TiVxs9Zgw=s88-c-k-c0x00ffffff-no-rj',
  },
  {
    id: 'show-champion',
    displayName: 'Show Champion',
    slot: { weekday: 3, hour: 17, minute: 0 },
    weekly: true,
    iconUrl:
      'https://yt3.ggpht.com/KmtLGIgpEOIRca9yfl8WzQedKkkooLw7kszl0ieVBfq7aq9u6PmFLdMIYAF2FcDONszSl1JZbA=s88-c-k-c0x00ffffff-no-rj',
  },
  {
    id: 'm-countdown',
    displayName: 'M Countdown',
    slot: { weekday: 4, hour: 18, minute: 0 },
    weekly: true,
    iconUrl:
      'https://yt3.ggpht.com/xPBuFrafbL_6Opr8UVDVKinGSQRqv1432LMo-7tRojZpdOd7N3hLeCegoQPX45iKEvQnnIrx=s88-c-k-c0x00ffffff-no-rj',
  },
  {
    id: 'music-bank',
    displayName: 'Music Bank',
    slot: { weekday: 5, hour: 17, minute: 15 },
    weekly: true,
    iconUrl:
      'https://yt3.ggpht.com/bfuCyrlo74z5K_0A1voFD7leSSlafqfb953tFQ4Oe5X9CFDN23X_vm07yV8f_YCY63dxBjiB=s88-c-k-c0x00ffffff-no-rj',
  },
  {
    id: 'music-core',
    displayName: 'Music Core',
    slot: { weekday: 6, hour: 15, minute: 20 },
    weekly: true,
    iconUrl:
      'https://yt3.ggpht.com/lMLCpSdIgJNZ11RW-0hyfU3Xb4f-molFbQFPn_302s1BAjJUFL8298P4Sbz_W76YEWtwscXi-48=s88-c-k-c0x00ffffff-no-rj',
  },
  {
    id: 'inkigayo',
    displayName: 'Inkigayo',
    slot: { weekday: 0, hour: 15, minute: 20 },
    weekly: true,
    iconUrl:
      'https://yt3.ggpht.com/GqzNZfMlBCgXYpAA74wuCs9HTEJ7ePtImt6QpXwk2qt6LJEIrZ8hEdPHeLPusnCCqoEGJb1pEQ=s88-c-k-c0x00ffffff-no-rj',
  },
] as const

// displayName (« Music Bank ») → avatar broadcaster, pour les surfaces UI
// (queue-row) qui n'ont que le titre de l'event.
export const SHOW_ICON_BY_TITLE: Record<string, string> = Object.fromEntries(
  SHOW_DESCRIPTORS.map((s) => [s.displayName, s.iconUrl]),
)

// displayName → id de route (« Music Bank » → music-bank) pour les pages
// épisode /show/[show]/[day].
export const SHOW_ID_BY_TITLE: Record<string, string> = Object.fromEntries(
  SHOW_DESCRIPTORS.map((s) => [s.displayName, s.id]),
)

/** Un jour sans émission, et qui le dit. */
export interface Break {
  /** `displayName` de l'émission. */
  showTitle: string
  kstDay: string
  sourceUrl: string
}

export interface ParsedLineup {
  show: ShowId
  /** Numéro d'épisode, null si la source ne le fournit pas. */
  episodeNumber: number | null
  /** Datetime UTC ISO 8601 du broadcast. */
  startAtIso: string
  /** Best of : d'anciens passages, aucun nouveau à attendre. */
  isHighlight: boolean
  /** La source ne date pas son programme : il peut être celui de la semaine passée. */
  undated?: boolean
  /** Liste brute, à passer à `extractCanonicalName` côté caller. */
  artistsRaw: string[]
  /** Label de la source qui a produit ce lineup (pour debug/log). */
  sourceLabel: string
}

/**
 * Interface d'un scraper de source. Implémentée par chaque module dans
 * `sources/*`. Le `aggregator` enchaîne primary + fallbacks via cette
 * abstraction.
 */
export interface SourceScraper {
  label: string
  /** URL canonique de la source — clé de la row `sources` correspondante
   * (provenance exacte des fallbacks : events.source_id doit
   * pointer le provider RÉEL du lineup, pas toujours le carrd). */
  sourceUrl: string
  /** Shows que ce scraper peut potentiellement fournir. */
  shows: readonly ShowId[]
  /** Fetch + parse. Doit throw en cas d'erreur réseau ; renvoie [] si pas de
   *  lineup trouvé (vs erreur fatale). */
  fetch(now: Date): Promise<ParsedLineup[]>
}
