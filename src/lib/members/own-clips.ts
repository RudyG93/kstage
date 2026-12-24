import { mentionsArtist } from '@/lib/scrapers/group-match'

const QUOTED = /(['"‘“「])[^'"’”」]*(['"’”」])/g

/**
 * Ce clip du groupe est-il celui d'UN membre ? Son nom doit être dans le crédit,
 * pas dans le titre de la chanson : « aespa 'Winter Song' » n'est pas un clip de
 * Winter. Exception : « 'Countdown (BELLE Solo)' », où le crédit est entre guillemets.
 */
export function isOwnClip(title: string, stageName: string): boolean {
  if (mentionsArtist(title.replace(QUOTED, ' '), stageName)) return true
  const solo = /\(([^()]*?)\s+(?:solo|ver\.?)\)/i.exec(title)
  return solo !== null && mentionsArtist(solo[1], stageName)
}
