import { creditOf } from '@/lib/events/listen'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'

/**
 * EXO-KASE, BSS, Orange Caramel : ce qu'elles sortent est rangé chez leur groupe, sous leur nom.
 *
 * On ne les cherche jamais par ce nom : « Moon » est aussi une chanteuse, et « NPC » un mot. Leur
 * page sur Kpop Wiki les désigne, ou leur numéro chez Apple Music et MusicBrainz.
 */
export interface SubUnit {
  id: string
  name: string
  name_aliases: string[]
  wiki_page: string | null
  /** Son groupe. */
  main: string
  mbid: string | null
  links: Record<string, string>
  debut_date: string | null
  discs_checked_at: string | null
}

export async function loadSubUnits(supabase: ServiceClient): Promise<SubUnit[]> {
  const rows = await fetchAllRows((from, to) =>
    supabase
      .from('groups')
      .select(
        'id, name, name_aliases, wiki_page, part_of, mbid, links, debut_date, discs_checked_at',
      )
      .not('part_of', 'is', null)
      .order('id')
      .range(from, to),
  )
  return rows.map(({ part_of, links, ...unit }) => ({
    ...unit,
    main: part_of!,
    links: (links ?? {}) as Record<string, string>,
  }))
}

const DAY_MS = 86_400_000
/** On chante un disque à la télé dans les semaines qui suivent, et on l'annonce trois avant. */
const ON_AIR_DAYS = { before: 21, after: 90 }

/**
 * Les noms de celles qui sortent un disque ces temps-ci, par groupe. Pendant ces semaines-là,
 * « BSS » dans un programme est SEVENTEEN ; le reste de l'année, ce n'est qu'un mot. EXO-KASE est
 * resté trente-huit fois parmi les inconnus (2027-01-02).
 */
export async function unitNamesOnAir(
  supabase: ServiceClient,
  now: Date = new Date(),
): Promise<Map<string, string[]>> {
  const dayAt = (days: number) => new Date(now.getTime() + days * DAY_MS).toISOString()
  const [units, releases] = await Promise.all([
    loadSubUnits(supabase),
    fetchAllRows((from, to) =>
      supabase
        .from('events')
        .select('group_id, title, groups!inner(name)')
        .eq('type', 'release')
        .eq('hidden', false)
        .gte('start_at', dayAt(-ON_AIR_DAYS.after))
        .lte('start_at', dayAt(ON_AIR_DAYS.before))
        .order('id')
        .range(from, to),
    ),
  ])
  const names = new Map<string, string[]>()
  for (const { main, name, name_aliases } of units) {
    const isOnAir = releases.some(
      ({ group_id, title, groups }) =>
        group_id === main && creditOf({ title, groupName: groups.name }).artist === name,
    )
    if (isOnAir) names.set(main, [...(names.get(main) ?? []), name, ...name_aliases])
  }
  return names
}
