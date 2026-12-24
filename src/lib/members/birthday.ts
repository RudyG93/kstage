/** Signe du zodiaque, du premier jour de chacun (MMJJ). Clés de traduction. */
const SIGNS = [
  [120, 'Aquarius'],
  [219, 'Pisces'],
  [321, 'Aries'],
  [420, 'Taurus'],
  [521, 'Gemini'],
  [621, 'Cancer'],
  [723, 'Leo'],
  [823, 'Virgo'],
  [923, 'Libra'],
  [1023, 'Scorpio'],
  [1122, 'Sagittarius'],
  [1222, 'Capricorn'],
] as const
export type ZodiacSign = (typeof SIGNS)[number][1]

/** Une date de naissance est un jour civil (« 2000-04-11 »), sans heure ni fuseau. */
const parts = (iso: string) => iso.slice(0, 10).split('-').map(Number)

export function zodiacSign(birthday: string): ZodiacSign {
  const [, month, day] = parts(birthday)
  const key = month * 100 + day
  // Avant le 20 janvier : le Capricorne commencé en décembre.
  return SIGNS.findLast(([from]) => key >= from)?.[1] ?? 'Capricorn'
}

/** Jours avant le prochain anniversaire ; 0 le jour même. `today` : « 2026-12-24 ». */
export function daysToBirthday(birthday: string, today: string): number {
  const [, month, day] = parts(birthday)
  const [year] = parts(today)
  const now = Date.parse(`${today}T00:00:00Z`)
  // Né un 29 février : `Date.UTC` donne le 1er mars les autres années.
  const thisYear = Date.UTC(year, month - 1, day)
  const next = thisYear >= now ? thisYear : Date.UTC(year + 1, month - 1, day)
  return (next - now) / 86_400_000
}

/**
 * La ou le plus jeune du groupe : « maknae », le mot que tous les fans emploient.
 * Seulement si toutes les dates sont connues, et sans ex æquo.
 */
export function maknaeOf<T extends { id: string; birthday: string | null }>(
  members: readonly T[],
): string | null {
  if (members.length < 2 || members.some((member) => !member.birthday)) return null
  const [first, second] = [...members].sort((a, b) => b.birthday!.localeCompare(a.birthday!))
  return first.birthday === second.birthday ? null : first.id
}
