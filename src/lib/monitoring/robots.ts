import type { TriggerableCron } from '@/lib/health/remedies'
import type { SourceCheck } from './health'

/** Un robot vu de l'administration : une tâche, et les sites qu'elle lit. */
export interface Robot {
  name: string
  does: string
  every: string
  /** Absent : on ne le lance pas à la main (envois de notifications). */
  cron?: TriggerableCron
  sources: readonly string[]
  /** Le fichier qu'il produit, à télécharger. */
  file?: string
}

export const ROBOTS: readonly Robot[] = [
  {
    name: 'Clips',
    does: 'Nouveaux MV et teasers des chaînes YouTube.',
    every: '1 fois par jour',
    cron: 'scrape-youtube',
    sources: ['youtube'],
  },
  {
    name: 'Sorties et concerts',
    does: 'Comebacks, tournées, nouveaux groupes, séparations, pauses et départs.',
    every: '1 fois par jour',
    cron: 'scrape-comebacks',
    sources: [
      'kpopofficial',
      'wikipedia',
      'kpop_wiki_concerts',
      'kopis',
      'fandom_debuts',
      'roster_watch',
      'group_status',
      'prominence',
    ],
  },
  {
    name: 'Pages comeback',
    does: 'Les sorties que personne n’a annoncées, puis les titres et vidéos de chacune, lus sur Kpop Wiki.',
    every: '2 fois par jour',
    cron: 'comeback-pages',
    sources: ['release_pages'],
  },
  {
    name: 'Solistes et sous-unités',
    does: 'Donne sa page à chaque membre qui a sorti un disque seul, avec ses sorties, ses passages et son portrait. Ses clips sont cherchés deux heures après. Et à chaque sous-unité d’un de nos groupes.',
    every: '1 fois par jour',
    cron: 'soloists',
    sources: ['soloists'],
  },
  {
    name: 'Liens d’écoute',
    does: 'Relie chaque nouveau disque à sa page Apple Music, et relève les pages Spotify notées sur Kpop Wiki.',
    every: '1 fois par jour',
    cron: 'listen-links',
    sources: ['apple_music', 'wiki_discs'],
  },
  {
    name: 'Discographies',
    does: 'Tous les disques de chaque artiste, lus chez Apple Music.',
    every: '1 fois par jour',
    cron: 'apple-albums',
    sources: ['apple_albums'],
  },
  {
    name: 'Fiches MusicBrainz',
    does: 'La page Spotify de chaque disque, et les réseaux sociaux qui manquent. Chaque artiste une fois par semaine.',
    every: '8 fois par jour',
    cron: 'discography',
    sources: ['discography'],
  },
  {
    name: 'Programmes des émissions',
    does: 'Qui passe dans les prochains épisodes.',
    every: '2 fois par jour',
    cron: 'scrape-music-shows',
    sources: ['music_shows'],
  },
  {
    name: 'Épisodes diffusés',
    does: 'Numéros, passages et vidéos après la diffusion.',
    every: '3 fois par jour',
    cron: 'aired-shows',
    sources: ['aired_shows'],
  },
  {
    name: 'Clips manquants',
    does: 'Compare les clips de chaque artiste à ceux que cite Kpop Wiki, et ajoute ceux qui manquent. Tous y passent en quelques nuits.',
    every: '2 fois par jour',
    cron: 'recover-mvs',
    sources: ['recover_mvs'],
  },
  {
    name: 'Images',
    does: 'Portraits, bandeaux, et l’image de chaque groupe, qui suit son dernier clip.',
    every: '1 fois par jour',
    cron: 'refresh-images',
    sources: ['refresh_images'],
  },
  {
    name: 'Chaînes YouTube',
    does: 'Trouve la chaîne des nouveaux groupes.',
    every: 'le lundi',
    cron: 'discover-channels',
    sources: ['channel_discovery'],
  },
  {
    name: 'Notifications',
    does: 'Alertes de sortie et résumé du jour.',
    every: '1 fois par jour',
    sources: ['notify_comebacks', 'send_digest'],
  },
  {
    name: 'Sauvegarde',
    does: 'Copie les artistes, sorties, concerts et émissions. Jamais les comptes.',
    every: '1 fois par jour',
    cron: 'backup',
    sources: ['backup'],
    file: '/admin/robots/backup',
  },
]

export type RobotState = 'ok' | 'watch' | 'down' | 'never'

export interface RobotStatus {
  state: RobotState
  lastRunAt: string | null
  alerts: string[]
}

/**
 * L'état d'un robot : celui de ses sources, la pire l'emporte. « En panne » se
 * mérite : toutes ses sources ont échoué au dernier passage, ou une source
 * indispensable est muette depuis deux passages.
 */
export function robotStatus(robot: Robot, checks: readonly SourceCheck[]): RobotStatus {
  const own = checks.filter((check) => robot.sources.includes(check.source))
  const ran = own.filter((check) => check.lastRunAt !== null)
  const alerts = own.flatMap((check) => check.alerts)
  const lastRunAt =
    ran
      .map((check) => check.lastRunAt!)
      .sort()
      .at(-1) ?? null

  if (ran.length === 0) return { state: 'never', lastRunAt, alerts }
  const failed = ran.filter((check) => check.lastStatus === 'error')
  const down = failed.length === ran.length || own.some((check) => check.silent)
  if (down) return { state: 'down', lastRunAt, alerts }
  const watch = alerts.length > 0 || ran.some((check) => check.lastStatus !== 'ok')
  return { state: watch ? 'watch' : 'ok', lastRunAt, alerts }
}
