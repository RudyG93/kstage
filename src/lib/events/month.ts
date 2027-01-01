export interface YearMonth {
  year: number
  month: number // 1-12
}

export const toIndex = ({ year, month }: YearMonth): number => year * 12 + month - 1
export const fromIndex = (i: number): YearMonth => ({
  year: Math.floor(i / 12),
  month: (i % 12) + 1,
})

/** Le mois suivant, ou le précédent avec `-1`. */
export const monthAfter = (month: YearMonth, by = 1): YearMonth => fromIndex(toIndex(month) + by)

/** Mars 2027 → « 2027-03 », comme dans l'adresse du calendrier. */
export const monthKey = ({ year, month }: YearMonth): string =>
  `${year}-${String(month).padStart(2, '0')}`

/** « 2027-03 » → mars 2027. Autre chose : `null`. */
export function parseMonthKey(raw: string | null | undefined): YearMonth | null {
  const found = /^(20\d{2})-(0[1-9]|1[0-2])$/.exec(raw ?? '')
  return found && { year: Number(found[1]), month: Number(found[2]) }
}
