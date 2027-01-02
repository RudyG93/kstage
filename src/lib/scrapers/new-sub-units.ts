import { slugify } from '@/lib/events/slug'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'
import { normalize } from './group-match'
import { fetchCategoryPages, fetchLeads, type WikiPage } from './kpop-wiki/client'
import { membersIn } from './kpop-wiki/group-status'
import { soloCareer } from './kpop-wiki/solo-career'
import { infoboxField, stripMarkup } from './kpop-wiki/wikitext'

const peopleIn = ({ wikitext }: WikiPage) =>
  (['current', 'inactive', 'former'] as const)
    .flatMap((field) => membersIn(wikitext, field))
    .map(({ page }) => page)

const CATEGORIES = ['Female subunits', 'Male subunits', 'Co-ed subunits']
/** Le wiki en avait 206 le 2027-01-02. */
const MAX_PAGES = 1_000

interface Home {
  id: string
  name: string
  slug: string
  agency: string | null
  is_solo: boolean
  part_of: string | null
  wiki_page: string | null
  disbanded_on: string | null
  on_hiatus: boolean
}
/** Une personne dans un groupe, par sa page sur le wiki. */
interface Seat {
  group_id: string
  wiki_page: string | null
}

interface NewSubUnit {
  name: string
  page: string
  main: Home
}

/** « gugudan OGUOGU », comme sa fiche l'écrit, et pas « Gugudan OGUOGU ». « Glow (sub-unit) » : Glow. */
function nameOf({ title, wikitext }: WikiPage): string {
  const name = stripMarkup(infoboxField(wikitext, 'name') ?? '')
  return normalize(name) === normalize(title) ? name : title.replace(/\s*\([^)]*\)$/, '')
}

/**
 * Les sous-unités du wiki dont tous les membres sont d'un de nos groupes, et qui ont sorti un
 * disque. « Triple H », de PENTAGON et d'Hyuna, est une collaboration. Pur.
 */
function findSubUnits(
  pages: readonly WikiPage[],
  groups: readonly Home[],
  seats: readonly Seat[],
  /** « Lizzy » mène à « Park Soo Ah » : le nom d'aujourd'hui de chaque page. */
  renamed: ReadonlyMap<string, string>,
): NewSubUnit[] {
  const seatsOf = Map.groupBy(seats, ({ wiki_page }) => wiki_page)
  const sizes = Map.groupBy(seats, ({ group_id }) => group_id)
  const isSilent = (group: Home) => Number(Boolean(group.disbanded_on) || group.on_hiatus)
  return pages.flatMap((page) => {
    const { discs, singles } = soloCareer(page.wikitext)
    const people = peopleIn(page).map((person) => renamed.get(person) ?? person)
    if (people.length < 2 || discs + singles === 0) return []
    const [main] = groups
      .filter(
        ({ id, is_solo, part_of }) =>
          !is_solo &&
          !part_of &&
          people.every((person) => seatsOf.get(person)?.some(({ group_id }) => group_id === id)),
      )
      // ODD EYE CIRCLE vient de LOONA, et chante aujourd'hui avec ARTMS.
      .toSorted(
        (a, b) => isSilent(a) - isSilent(b) || sizes.get(b.id)!.length - sizes.get(a.id)!.length,
      )
    return main ? [{ name: nameOf(page), page: page.title, main }] : []
  })
}

export interface NewSubUnitsResult {
  read: number
  created: string[]
  errors: string[]
}

/**
 * Donne sa page à chaque sous-unité de nos groupes. Ses membres, ses autres noms et son image
 * arrivent avec les robots suivants. Sans elles, « Twinkle » manquait à Girls' Generation, et
 * « Monster » à Red Velvet (2027-01-02).
 */
export async function addSubUnits(
  supabase: ServiceClient,
  { read = fetchCategoryPages, leads = fetchLeads } = {},
): Promise<NewSubUnitsResult> {
  const result: NewSubUnitsResult = { read: 0, created: [], errors: [] }
  const all: WikiPage[] = []
  for (const category of CATEGORIES) {
    const { pages, error } = await read(category, MAX_PAGES)
    all.push(...pages)
    if (error) result.errors.push(error)
  }
  result.read = all.length

  const [groups, members] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('groups')
        .select('id, slug, name, agency, is_solo, part_of, wiki_page, disbanded_on, on_hiatus')
        .order('id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase.from('members').select('group_id, slug, wiki_page').order('id').range(from, to),
    ),
  ])
  const known = new Set([...groups, ...members].map(({ wiki_page }) => wiki_page))
  const pages = all.filter(({ title }) => !known.has(title))
  const strangers = new Set(pages.flatMap(peopleIn).filter((person) => !known.has(person)))
  const renamed = new Map(
    [...(await leads([...strangers]))].map(([asked, { title }]) => [asked, title]),
  )
  const taken = new Set([...groups, ...members].map(({ slug }) => slug))
  for (const { name, page, main } of findSubUnits(pages, groups, members, renamed)) {
    const label = `${name} (${main.name})`
    // « MAMAMOO+ » ne peut pas avoir l'adresse de MAMAMOO.
    const short = name.replace('+', ' plus')
    const slug = [slugify(short), slugify(`${short} ${main.name}`)].find(
      (one) => one && !taken.has(one),
    )
    if (!slug) {
      result.errors.push(`${label} : pas d’adresse libre`)
      continue
    }
    taken.add(slug)
    const { error } = await supabase.from('groups').insert({
      slug,
      name,
      wiki_page: page,
      part_of: main.id,
      agency: main.agency,
      confidence: 'monitored',
      discreet: true,
      discreet_locked: true,
    })
    if (error) result.errors.push(`${label} : ${error.message}`)
    else result.created.push(label)
  }
  return result
}
