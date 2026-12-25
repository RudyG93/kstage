/** Dix mille abonnés ouvrent la porte (`debutGateDecision`) ; les fans Deezer, l'œil de Rudy. */
export const MIN_YT_SUBS = 10_000
export const MIN_DEEZER_FANS = 5_000

const DAY_MS = 86_400_000
const DEBUT_WINDOW_DAYS = 30

export interface Standing {
  subs: number
  fans: number
  /** Abonnés le jour où le robot l'a repéré. */
  subsBefore?: number | null
  debutDate?: string | null
}

/**
 * Mérite-t-il qu'on s'y arrête ? Il passe la barre sans être entré (il lui manque
 * une date de débuts), son audience monte vite, ou il débute ces jours-ci. Les
 * autres restent en attente et relus : A2O LITE avait 1 340 abonnés la veille.
 */
export function standsOut(
  { subs, fans, subsBefore, debutDate }: Standing,
  nowMs = Date.now(),
): boolean {
  if (subs >= MIN_YT_SUBS || fans >= MIN_DEEZER_FANS) return true
  if (subsBefore && subs >= subsBefore * 1.5 && subs - subsBefore >= 1_000) return true
  const days = debutDate ? Math.abs(Date.parse(debutDate) - nowMs) / DAY_MS : Infinity
  return days <= DEBUT_WINDOW_DAYS && subs >= MIN_YT_SUBS / 4
}
