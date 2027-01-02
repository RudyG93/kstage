import { creditOf } from '@/lib/events/listen'
import { mentionsArtist } from '@/lib/scrapers/group-match'

export interface Unit {
  name: string
  name_aliases: readonly string[]
}

interface Dated {
  type: string
  title: string
  singers?: string | null
  stage_title?: string | null
  groups: { name: string } | null
}

/** « MAMAMOO+ », sans son signe, serait MAMAMOO. Et « 정한×조슈아 » s'écrit aussi avec un X. */
const isNamedIn = (text: string, { name, name_aliases }: Unit) =>
  [name, ...name_aliases].some((one) =>
    one.endsWith('+')
      ? text.toLowerCase().includes(one.toLowerCase())
      : mentionsArtist(text.replaceAll('×', 'x'), one),
  )

/** Parmi les dates de son groupe, celles que signe cette sous-unité : tout y est rangé à son nom. */
export function isByUnit(event: Dated, unit: Unit): boolean {
  const { type, title, singers, stage_title, groups } = event
  if (type === 'concert') return title.endsWith(`(${unit.name})`)
  if (type === 'music_show') return Boolean(stage_title) && isNamedIn(stage_title!, unit)
  if (type === 'release')
    return creditOf({ title, groupName: groups?.name ?? '' }).artist === unit.name
  return singers === unit.name
}
