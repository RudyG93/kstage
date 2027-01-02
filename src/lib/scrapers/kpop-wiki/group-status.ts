import { parseBirthdayFromWikitext } from '@/lib/scrapers/debuts/fandom-birthdays'
import { byMainPage, pagesToMove, type PlaceGroup, type Seated } from '@/lib/members/main-page'
import { compact, nameKeys } from '@/lib/members/names'
import { normalize } from '@/lib/scrapers/group-match'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'
import type { Database } from '@/types/database'
import { slugify } from '../debuts/ingest'
import {
  NOTHING_NEW,
  refreshAbout,
  type AboutSummary,
  type DisputedDate,
  type KnownArtist,
} from './about'
import { accountChecker, newAccounts, type CheckAccount } from './accounts'
import { fetchLeads, type WikiLead } from './client'
import { birthNameOf } from './solo-career'
import { foreignNames, koreanNames, personNames } from './names'
import { infoboxField, linkTargets, parseWikiDate, parseWikiDates, stripMarkup } from './wikitext'

/**
 * Séparations, pauses, départs et changements de nom, lus chaque jour sur Kpop
 * Wiki. Une vingtaine de requêtes pour tous les groupes : la fiche et les
 * catégories de 50 pages tiennent dans une seule.
 */

export interface GroupStatus {
  /** « 2026-10-10 » ; une année seule devient son dernier jour, seule l'année s'affiche. */
  disbandedOn: string | null
  onHiatus: boolean
  /** Séparé un jour, de nouveau en activité : BESTie. */
  reformed: boolean
}

const yearsOf = (text: string) => [...text.matchAll(/\b(?:19|20)\d{2}\b/g)].map(Number)
const latest = (years: readonly number[]) => (years.length > 0 ? Math.max(...years) : null)

/**
 * « October 10, 2026 », « August 2025 », « c. 2025 » → une date, ou null. La dernière quand il y en
 * a plusieurs : I.O.I s'est séparé en 2017, puis de nouveau en 2026.
 */
function looseDate(text: string): string | null {
  const year = latest(yearsOf(text))
  if (!year) return null
  const day = parseWikiDates(text)
    .filter((date) => date.startsWith(`${year}-`))
    .toSorted()
    .at(-1)
  const month = new RegExp(`([A-Za-z]+)\\s+${year}\\b`).exec(text)?.[1]
  return day ?? (month && parseWikiDate(`${month} 1, ${year}`)) ?? `${year}-12-31`
}

const inCategories = (categories: readonly string[], kind: 'disbandments' | 'reformations') =>
  latest(categories.flatMap((name) => (name.endsWith(kind) ? yearsOf(name) : [])))

/**
 * Pur. Un groupe reformé (BESTie, 2018 puis 2026) est en activité : ses années
 * dépassent celle de la séparation, ou finissent par « present ». À moins de s'être
 * séparé encore après, comme I.O.I : reformé en février 2026, fini en décembre.
 */
export function readStatus({ wikitext, categories }: WikiLead, today: string): GroupStatus {
  const active = infoboxField(wikitext, 'years') ?? ''
  const dated = (field: 'disbanded' | 'reformed', kind: 'disbandments' | 'reformations') => {
    const year = inCategories(categories, kind)
    return (
      looseDate(stripMarkup(infoboxField(wikitext, field) ?? '')) ?? (year ? `${year}-12-31` : null)
    )
  }
  const announced = dated('disbanded', 'disbandments')
  const reformed = dated('reformed', 'reformations')

  const goesOn =
    /present/i.test(active) ||
    (announced !== null &&
      ((latest(yearsOf(active)) ?? 0) > Number(announced.slice(0, 4)) ||
        (reformed ?? '') >= announced))
  // « 31 décembre 2026 » lu en juillet : une séparation n'est pas datée dans l'avenir.
  if (announced && !goesOn)
    return { disbandedOn: announced > today ? today : announced, onHiatus: false, reformed: false }
  // « 2009–2016 ; 2019–2021 » : f(x) ne s'est pas séparé, et le wiki n'écrit pas qu'il est en pause
  // (2027-01-02). Une année entière sans rien le dit.
  const isQuiet =
    !/present/i.test(active) &&
    (latest(yearsOf(active)) ?? Infinity) < Number(today.slice(0, 4)) - 1
  const onHiatus = isQuiet || /hiatus|inactive/i.test(active)
  return { disbandedOn: null, onHiatus, reformed: announced !== null && !onHiatus }
}

/**
 * « [[Rana (VVS)|Rana]] » → Rana. « [[JAYN (singer)|Junghoon]] » → Junghoon, et
 * JAYN : le nom d'alors, puis celui de sa page.
 */
interface Listed {
  names: string[]
  /** Sa page : la même dans deux groupes, c'est la même personne. */
  page: string
}

export const membersIn = (wikitext: string, field: 'current' | 'inactive' | 'former'): Listed[] =>
  [
    ...(infoboxField(wikitext, field) ?? '').matchAll(/\[\[([^\]|#]+)[^\]|]*(?:\|([^\]]+))?\]\]/g),
  ].map(([, page, label]) => {
    const names = [label ?? page, page].map((name) => name.replace(/\s*\([^)]*\)\s*$/, '').trim())
    return { names: [...new Set(names)], page: page.trim() }
  })

export interface KnownGroup {
  id: string
  name: string
  debut_date: string | null
  /** Sa page, déjà reconnue un autre jour. */
  wiki_page?: string | null
  /** Le groupe de cette sous-unité. */
  part_of?: string | null
  /** Son nom coréen, entre autres. */
  name_aliases?: string[]
  members: {
    id: string
    stage_name: string
    real_name: string | null
    birthday: string | null
    status: string
    on_hiatus: boolean
  }[]
}

const isGroupPage = ({ wikitext }: WikiLead) =>
  /\{\{(?:Infobox[ _](?:musical[ _]artist|group)|Group infobox)/i.test(wikitext)

/** Dans un groupe connu, plus d'arrivées d'un coup serait une page mal lue. */
const MAX_JOINED = 8
const DEBUT_TOLERANCE_MS = 45 * 86_400_000

/**
 * La page parle-t-elle de CE groupe ? Deux VVS se sont séparés en 2026, un de
 * filles et un de garçons : le nom ne suffit pas. Il faut la même date de débuts,
 * ou la moitié des membres. À défaut des deux, le même nom coréen : n Moi, ajouté avant
 * l'annonce de ses débuts, restait sans date et sans membres (2027-01-02).
 */
export function isSameGroup(page: WikiLead, group: KnownGroup): boolean {
  if (!isGroupPage(page)) return false
  const { debut_date: debut, members } = group
  const debuts = parseWikiDates(stripMarkup(infoboxField(page.wikitext, 'debut') ?? ''))
  if (
    debut &&
    debuts.some((date) => Math.abs(Date.parse(date) - Date.parse(debut)) < DEBUT_TOLERANCE_MS)
  )
    return true
  if (!debut && members.length === 0) {
    const korean = koreanNames(page.wikitext).map(normalize)
    return (group.name_aliases ?? []).some((alias) => korean.includes(normalize(alias)))
  }
  const listed = (['current', 'inactive', 'former'] as const).flatMap((field) =>
    membersIn(page.wikitext, field),
  )
  const shared = members.filter((member) => listed.some(({ names }) => isMember(member, names)))
  return shared.length >= 2 && shared.length * 2 >= members.length
}

/** « Doojoon » et « Dujun », « Gahyeon » et « Gahyun », « Ahn » et « An » : le même son. */
const bySound = (name: string) =>
  compact(name)
    .replace(/oo/g, 'u')
    .replace(/yeo/g, 'yu')
    .replace(/([aeou])h(?![aeiouy])/g, '$1')
    .replace(/b$/, 'p')

/** L'un des noms est l'autre, avec ou sans nom de famille. */
const sameName = (a: string, b: string) =>
  [...nameKeys(a)].some((key) => bySound(key) === bySound(b)) ||
  [...nameKeys(b)].some((key) => bySound(key) === bySound(a))

/** Dans un même groupe seulement, où deux noms si proches sont une seule personne. */
export const isMember = (
  member: Pick<KnownGroup['members'][number], 'stage_name' | 'real_name'>,
  names: readonly string[],
) =>
  names.some(
    (name) =>
      normalize(member.stage_name) === normalize(name) ||
      sameName(member.stage_name, name) ||
      (member.real_name !== null && sameName(member.real_name, name)),
  )

/** Le nouveau nom, si la fiche dit que le nôtre est l'ancien : « NWH:I » → « OF'CORE ». */
export function newName({ wikitext }: WikiLead, name: string): string | null {
  const current = stripMarkup(infoboxField(wikitext, 'name') ?? '')
  const formerly = (infoboxField(wikitext, 'formerly') ?? '').split(/<br\s*\/?>/i)
  const wasOurs = formerly.some((former) => {
    // Le nom d'avant les débuts n'a jamais été le nôtre.
    if (/pre-debut/i.test(former)) return false
    return normalize(stripMarkup(former).split('(')[0]) === normalize(name)
  })
  return current && wasOurs && normalize(current) !== normalize(name) ? current : null
}

export interface MemberChanges {
  /** Identifiants de nos fiches. */
  left: string[]
  paused: string[]
  resumed: string[]
  /** Noms du wiki que nous n'avons pas. */
  joined: { name: string; onHiatus: boolean; page: string }[]
  /** Nos membres que le wiki ne nomme pas : une graphie à rapprocher à la main. */
  unknown: string[]
}

/**
 * Pur : qui a changé. Un départ se lit quand le wiki range le membre parmi les
 * anciens d'un groupe encore en activité ; à la séparation, tous y passent, et
 * la page garde son line-up.
 *
 * Un nouveau n'est ajouté que si TOUS les nôtres sont reconnus. Sinon « Jeon Min
 * Wook » entrerait à côté de J-MIN, et « Joohoney » à côté de Jooheon.
 */
export function memberChanges({ wikitext }: WikiLead, group: KnownGroup): MemberChanges {
  const current = membersIn(wikitext, 'current')
  const inactive = membersIn(wikitext, 'inactive')
  const former = membersIn(wikitext, 'former')
  const changes: MemberChanges = { left: [], paused: [], resumed: [], joined: [], unknown: [] }
  const arrival = (one: Listed) => ({
    name: one.names[0],
    onHiatus: inactive.includes(one),
    page: one.page,
  })
  // Aucun membre chez nous : on prend le line-up entier, même celui d'un groupe séparé.
  if (group.members.length === 0) {
    const together = [...current, ...inactive]
    const lineup = together.length > 0 ? together : former
    if (lineup.length > 1) changes.joined = lineup.map(arrival)
    return changes
  }
  if (current.length === 0) return changes
  for (const member of group.members) {
    if (member.status !== 'active') continue
    const among = (list: readonly Listed[]) => list.some(({ names }) => isMember(member, names))
    if (among(current)) {
      if (member.on_hiatus) changes.resumed.push(member.id)
    } else if (among(inactive)) {
      if (!member.on_hiatus) changes.paused.push(member.id)
    } else if (among(former)) changes.left.push(member.id)
    else changes.unknown.push(member.stage_name)
  }
  if (changes.unknown.length === 0) {
    changes.joined = [...current, ...inactive]
      .filter(({ names }) => !group.members.some((member) => isMember(member, names)))
      .map(arrival)
  }
  return changes
}

/** Une personne dans un groupe, et la page que le wiki lui donne. */
interface Seat extends Seated {
  birthday: string | null
  page: string
}

/**
 * Pur : qui est la même personne d'un groupe à l'autre. MISAMO, V8 ou Aura
 * rejouaient Momo, Vernon et SeoYeon comme des inconnus : sans date de naissance
 * le jour de l'ajout, rien ne les reliait. Une même page wiki le dit sans doute.
 * Rend les fiches à rattacher, jamais celles qui le sont déjà.
 */
function samePeople(seats: readonly Seat[]): { id: string; canonicalId: string }[] {
  return [...Map.groupBy(seats, ({ page }) => page).values()].flatMap((one) => {
    const main = new Set(one.map(({ id, canonical_id }) => canonical_id ?? id))
    const birthdays = new Set(one.flatMap(({ birthday }) => birthday ?? []))
    if (main.size < 2 || birthdays.size > 1) return []
    const loose = one.filter(({ canonical_id }) => canonical_id === null)
    const known = new Set(one.flatMap(({ canonical_id }) => canonical_id ?? []))
    if (known.size > 1) return []
    const [kept] = known.size === 1 ? known : loose.toSorted(byMainPage).map(({ id }) => id)
    return loose.flatMap(({ id }) => (id === kept ? [] : [{ id, canonicalId: kept }]))
  })
}

/** La page de chaque groupe : d'abord son nom, puis ce que propose une homonymie. */
async function findPages(groups: readonly KnownGroup[]): Promise<Map<string, WikiLead>> {
  const own = new Map<string, WikiLead>()
  // « Verivery » s'écrit VERIVERY sur le wiki, « MW:MEU » MWMEU, et rien n'y renvoie. Une
  // sous-unité n'a que sa page : « MAMAMOO+ », sans son signe, mène à MAMAMOO.
  const titlesOf = ({ name, wiki_page, part_of }: KnownGroup) =>
    part_of
      ? [wiki_page ?? '']
      : [
          ...(wiki_page ? [wiki_page] : []),
          name,
          name.toUpperCase(),
          name.replace(/[^\p{L}\p{N} ]/gu, ''),
          `${name} (group)`,
        ]
  const first = await fetchLeads([...new Set(groups.flatMap(titlesOf).filter(Boolean))])
  const others = new Map<string, string[]>()
  for (const group of groups) {
    const pages = titlesOf(group).flatMap((title) => first.get(title) ?? [])
    const page = pages.find((candidate) => isSameGroup(candidate, group))
    if (page) own.set(group.id, page)
    else {
      const links = pages
        .filter(({ wikitext }) => /\{\{(?:Disambig|For\||Distinguish)/i.test(wikitext))
        .flatMap(({ wikitext }) => linkTargets(wikitext))
        .filter((title) => normalize(title).startsWith(normalize(group.name)))
      others.set(group.id, [
        ...new Set([...links, `${group.name} (girl group)`, `${group.name} (boy group)`]),
      ])
    }
  }
  const second = await fetchLeads([...new Set([...others.values()].flat())])
  for (const group of groups) {
    const page = others
      .get(group.id)
      ?.flatMap((title) => second.get(title) ?? [])
      .find((candidate) => isSameGroup(candidate, group))
    if (page) own.set(group.id, page)
  }
  return own
}

export interface GroupStatusSummary extends AboutSummary {
  checked: number
  found: number
  disbanded: string[]
  reformed: string[]
  paused: string[]
  resumed: string[]
  left: string[]
  joined: string[]
  renamed: string[]
  /** Fiches rattachées à la même personne dans un autre groupe. */
  linked: number
  /** Pages passées d'un ancien groupe à celui d'aujourd'hui. */
  moved: string[]
  /** Artistes et membres dont un nom coréen ou japonais vient d'être appris. */
  named: number
  /** Membres dont la fiche a gagné un vrai nom, ou un compte. */
  completed: number
  /** Dates de naissance trouvées, et celles où le wiki ne dit pas comme nous. */
  born: string[]
  disputed: DisputedDate[]
  /** À rapprocher à la main : nos noms que le wiki n'a pas. */
  unknown: string[]
  /** Groupes sans page reconnue : souvent une date de débuts fausse chez nous. */
  missing: string[]
}

const MEMBER_FIELDS =
  'id, group_id, slug, stage_name, real_name, other_names, wiki_page, birthday, status, on_hiatus, canonical_id, photo_url, photo_source_key, photo_credit, links'

export async function refreshGroupStatus(supabase: ServiceClient): Promise<GroupStatusSummary> {
  const { data, error } = await supabase
    .from('groups')
    .select(
      'id, slug, name, is_solo, part_of, debut_date, disbanded_on, on_hiatus, name_aliases, other_names, wiki_page, image_url, agency, fandom_name, links',
    )
    .limit(1000)
  if (error) throw new Error(`groupes : ${error.message}`)
  const rows = await fetchAllRows((from, to) =>
    supabase.from('members').select(MEMBER_FIELDS).order('id').range(from, to),
  )
  const membersOf = Map.groupBy(rows, (member) => member.group_id)
  const artists = data.map((group) => ({ ...group, members: membersOf.get(group.id) ?? [] }))
  const groups = artists.filter(({ is_solo }) => !is_solo)

  const pages = await findPages(groups)
  const today = new Date().toISOString().slice(0, 10)
  const summary: GroupStatusSummary = {
    checked: groups.length,
    found: pages.size,
    disbanded: [],
    reformed: [],
    paused: [],
    resumed: [],
    left: [],
    joined: [],
    renamed: [],
    linked: 0,
    moved: [],
    named: 0,
    completed: 0,
    born: [],
    disputed: [],
    ...NOTHING_NEW,
    unknown: [],
    missing: groups.filter(({ id }) => !pages.has(id)).map(({ name }) => name),
  }

  // « 비비 » est BIBI et ViVi : un nom déjà pris ne désignerait plus personne.
  const taken = new Set(
    artists.flatMap(({ name, name_aliases }) => [name, ...name_aliases].map(normalize)),
  )
  const known: KnownArtist[] = []
  for (const group of groups) {
    const page = pages.get(group.id)
    if (!page) continue
    const { disbandedOn, onHiatus, reformed } = readStatus(page, today)
    const patch: {
      name?: string
      debut_date?: string
      disbanded_on?: string | null
      on_hiatus?: boolean
      name_aliases?: string[]
      other_names?: string[]
      wiki_page?: string
    } = {}
    if (page.title !== group.wiki_page) patch.wiki_page = page.title
    const debut = parseWikiDates(infoboxField(page.wikitext, 'debut') ?? '')[0]
    if (!group.debut_date && debut) patch.debut_date = debut
    // Une date déjà connue reste : elle a pu être corrigée à la main.
    if (disbandedOn && !group.disbanded_on) {
      patch.disbanded_on = disbandedOn
      summary.disbanded.push(group.name)
    } else if (reformed && group.disbanded_on) {
      patch.disbanded_on = null
      summary.reformed.push(group.name)
    }
    if (onHiatus !== group.on_hiatus) {
      patch.on_hiatus = onHiatus
      summary[onHiatus ? 'paused' : 'resumed'].push(group.name)
    }
    // Qui ne chante plus garde le nom qu'on lui connaît : quatre membres de B.A.P sont revenus en
    // 2024 sous leurs quatre noms, et la page du groupe a pris celui-là.
    const renamed = disbandedOn || onHiatus ? null : newName(page, group.name)
    if (renamed) {
      patch.name = renamed
      summary.renamed.push(`${group.name} → ${renamed}`)
    }
    const learned = koreanNames(page.wikitext).filter((name) => !taken.has(normalize(name)))
    for (const name of learned) taken.add(normalize(name))
    // L'ancien nom reste un alias : les clips et les programmes d'hier le portent.
    const aliases = new Set([...group.name_aliases, ...(renamed ? [group.name] : []), ...learned])
    if (aliases.size > group.name_aliases.length) patch.name_aliases = [...aliases]
    const foreign = foreignNames(page.wikitext)
    if (foreign.length > 0 && String(foreign) !== String(group.other_names))
      patch.other_names = foreign
    if (learned.length > 0 || patch.other_names) summary.named++
    // Les pages se rangent plus bas, d'après l'état d'aujourd'hui.
    group.on_hiatus = onHiatus
    if (patch.disbanded_on !== undefined) group.disbanded_on = patch.disbanded_on
    const isOver = disbandedOn !== null || group.disbanded_on !== null
    known.push({ ...group, wikitext: page.wikitext, isOver })
    if (Object.keys(patch).length > 0) {
      const { error: failed } = await supabase.from('groups').update(patch).eq('id', group.id)
      if (failed) throw new Error(`${group.name} : ${failed.message}`)
    }

    if (disbandedOn && group.members.length > 0) continue
    const { left, paused, resumed, joined, unknown } = memberChanges(page, group)
    summary.unknown.push(...unknown.map((name) => `${name} (${group.name})`))
    const named = (ids: readonly string[]) =>
      group.members
        .filter(({ id }) => ids.includes(id))
        .map(({ stage_name }) => `${stage_name} (${group.name})`)
    for (const [ids, change, list] of [
      [left, { status: 'former' as const, on_hiatus: false }, summary.left],
      [paused, { on_hiatus: true }, summary.paused],
      [resumed, { on_hiatus: false }, summary.resumed],
    ] as const) {
      if (ids.length === 0) continue
      const { error: failed } = await supabase.from('members').update(change).in('id', ids)
      if (failed) throw new Error(`${group.name} : ${failed.message}`)
      list.push(...named(ids))
    }
    const slugs = new Set(group.members.map(({ slug }) => slug))
    const arrivals = joined
      .map(({ name, onHiatus: paused, page }) => ({
        page,
        row: {
          group_id: group.id,
          stage_name: name,
          slug: `${group.slug}-${slugify(name)}`,
          on_hiatus: paused,
        },
      }))
      .filter(({ row }) => !slugs.has(row.slug))
      .slice(0, group.members.length > 0 ? MAX_JOINED : undefined)
    if (arrivals.length > 0) {
      const { data: added, error: failed } = await supabase
        .from('members')
        .insert(arrivals.map(({ row }) => row))
        .select(MEMBER_FIELDS)
      if (failed) throw new Error(`${group.name} : ${failed.message}`)
      // Reliés plus bas, dans ce même passage : ShiOn arrive chez tripleS, et
      // celle d'Aura est la même personne.
      rows.push(...added)
      group.members.push(...added)
      summary.joined.push(...added.map(({ stage_name }) => `${stage_name} (${group.name})`))
    }
  }

  // Un soliste sans page reconnue pourrait recevoir celle d'un homonyme.
  const soloists = artists.filter(({ is_solo, wiki_page }) => is_solo && wiki_page)
  const ownPages = await fetchLeads(soloists.flatMap(({ wiki_page }) => wiki_page ?? []))
  for (const soloist of soloists) {
    const asked = soloist.wiki_page ?? ''
    const page = ownPages.get(asked)
    if (!page) continue
    known.push({ ...soloist, wikitext: page.wikitext, isOver: soloist.disbanded_on !== null })
    soloist.wiki_page = titleNow(asked, page)
    if (soloist.wiki_page === asked) continue
    const { error: failed } = await supabase
      .from('groups')
      .update({ wiki_page: soloist.wiki_page })
      .eq('id', soloist.id)
    if (failed) throw new Error(`page de ${soloist.name} : ${failed.message}`)
  }
  const check = accountChecker()
  Object.assign(summary, await refreshAbout(supabase, known, check))

  const seats = artists.flatMap((group) => seatsOf(group, pages.get(group.id)))
  await followRenames(seats, rows)
  await readProfiles(supabase, seats, rows, summary, check)
  await savePages(supabase, seats, rows)

  const rowOf = new Map(rows.map((row) => [row.id, row]))
  /** Ses autres fiches, son cœur chez les fans et ses clips la suivent (migration 0115). */
  const follow = async (id: string, canonicalId: string) => {
    const { error: failed } = await supabase
      .from('members')
      .update({ canonical_id: canonicalId })
      .eq('id', id)
    if (failed) throw new Error(`fiches en double : ${failed.message}`)
    for (const row of rows)
      if (row.id === id || row.canonical_id === id)
        row.canonical_id = row.id === canonicalId ? null : canonicalId
    const patch = inherited(rowOf.get(canonicalId), rowOf.get(id))
    if (Object.keys(patch).length > 0)
      await supabase.from('members').update(patch).eq('id', canonicalId)
  }
  for (const { id, canonicalId } of samePeople(seats)) {
    await follow(id, canonicalId)
    summary.linked++
  }
  const groupOf = new Map(artists.map((artist) => [artist.id, artist]))
  const places = rows.flatMap((row) => {
    const group = groupOf.get(row.group_id)
    return group ? [{ ...row, group }] : []
  })
  for (const { from, to } of pagesToMove(places)) {
    await follow(from.id, to.id)
    summary.moved.push(`${to.stage_name} : ${from.group.name} → ${to.group.name}`)
  }
  return summary
}

type ProfiledMember = Pick<
  Database['public']['Tables']['members']['Row'],
  | 'id'
  | 'group_id'
  | 'stage_name'
  | 'birthday'
  | 'other_names'
  | 'real_name'
  | 'links'
  | 'status'
  | 'canonical_id'
>

/** Par paquets : au premier passage, ils sont 1 700. Chaque ligne porte les mêmes colonnes. */
async function saveMembers(
  supabase: ServiceClient,
  rows: readonly Database['public']['Tables']['members']['Insert'][],
): Promise<void> {
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await supabase
      .from('members')
      .upsert(rows.slice(i, i + 200), { onConflict: 'id' })
    if (error) throw new Error(`fiches des membres : ${error.message}`)
  }
}

/** Le titre d'aujourd'hui de la page de quelqu'un. */
function titleNow(asked: string, page: WikiLead | undefined): string {
  // Une page retirée mène à celle du groupe : deux membres passeraient pour une seule personne.
  if (!page || !/\{\{\s*Infobox person\b/i.test(page.wikitext)) return asked
  // Le wiki met une majuscule à « pH-1 ».
  return page.title.toLowerCase() === asked.toLowerCase() ? asked : page.title
}

/**
 * Un groupe cite parfois un ancien titre : « Lizzy » mène à « Park Soo Ah ». Jackson avait deux
 * pages ici, parce que la sienne avait changé de nom sur le wiki (2027-01-02). Seules les citations
 * qui ne disent pas la page qu'on connaît sont demandées.
 */
async function followRenames(
  seats: readonly Seat[],
  rows: readonly { id: string; wiki_page: string | null }[],
): Promise<void> {
  const knownPage = new Map(rows.map(({ id, wiki_page }) => [id, wiki_page]))
  const unsure = seats.filter(({ id, page }) => page !== knownPage.get(id))
  const leads = await fetchLeads([...new Set(unsure.map(({ page }) => page))])
  for (const seat of unsure) seat.page = titleNow(seat.page, leads.get(seat.page))
}

/** Une sortie en solo cite cette page : « Renjun », ou « Hyunjin (Stray Kids) ». */
async function savePages(
  supabase: ServiceClient,
  seats: readonly Seat[],
  rows: readonly Pick<
    Database['public']['Tables']['members']['Row'],
    'id' | 'group_id' | 'stage_name' | 'wiki_page'
  >[],
): Promise<void> {
  const pageOf = new Map(seats.map(({ id, page }) => [id, page]))
  const moved = rows.flatMap(({ id, group_id, stage_name, wiki_page }) => {
    const page = pageOf.get(id)
    return page && page !== wiki_page ? [{ id, group_id, stage_name, wiki_page: page }] : []
  })
  await saveMembers(supabase, moved)
}

/**
 * La page de chacun : sa date de naissance, et ses noms dans un autre alphabet. Sans date, pas
 * d'anniversaire : Manon et Sophia (KATSEYE) n'en avaient pas, la date n'étant cherchée que le
 * jour de leur ajout. Ce qui manque est donc cherché chaque jour. Le reste est comparé au wiki, un
 * septième par jour : les dates de Juyeon, Rora et Gunwook étaient fausses, et une date plausible
 * ne se remarque pas (2027-01-01).
 */
async function readProfiles(
  supabase: ServiceClient,
  seats: readonly Seat[],
  rows: readonly ProfiledMember[],
  summary: GroupStatusSummary,
  check: CheckAccount,
): Promise<void> {
  const weekday = new Date().getUTCDay()
  const byId = new Map(rows.map((row) => [row.id, row]))
  const due = seats.flatMap((seat) => {
    const member = byId.get(seat.id)
    const isMissing = !member?.birthday || member.other_names === null
    const isItsDay = Number.parseInt(seat.id.slice(0, 8), 16) % 7 === weekday
    return member && (isMissing || isItsDay) ? [{ seat, member }] : []
  })
  const leads = await fetchLeads([...new Set(due.map(({ seat }) => seat.page))])
  const profiles = new Map(due.map(({ seat }) => [seat, leads.get(seat.page)]))
  const pageOf = (seat: Seat) => profiles.get(seat)?.wikitext ?? ''
  for (const { seat } of due) seat.page = titleNow(seat.page, profiles.get(seat))

  const renamed = due.flatMap(({ seat, member }) => {
    const other_names = personNames(pageOf(seat))
    const isNews = member.other_names === null || other_names.length > 0
    if (!isNews || String(other_names) === String(member.other_names)) return []
    const { id, group_id, stage_name } = member
    return [{ id, group_id, stage_name, other_names }]
  })
  summary.named += renamed.filter(({ other_names }) => other_names.length > 0).length
  await saveMembers(supabase, renamed)
  await completeMembers(supabase, due, pageOf, summary, check)

  for (const { seat, member } of due) {
    const born = parseBirthdayFromWikitext(pageOf(seat))
    if (!born || born === seat.birthday) continue
    if (seat.birthday) {
      // Elle a pu être corrigée à la main : on le signale, sans y toucher.
      summary.disputed.push({ id: member.id, name: member.stage_name, wiki: born })
      continue
    }
    const { error } = await supabase.from('members').update({ birthday: born }).eq('id', member.id)
    if (error) throw new Error(`anniversaire de ${member.stage_name} : ${error.message}`)
    seat.birthday = member.birthday = born
    summary.born.push(member.stage_name)
  }
}

/**
 * Son vrai nom et ses comptes, sur la fiche qui a sa page. Deux tiers des membres n'avaient ni l'un
 * ni l'autre (2027-01-02). Qui a quitté le métier est laissé tranquille.
 */
async function completeMembers(
  supabase: ServiceClient,
  due: readonly { seat: Seat; member: ProfiledMember }[],
  pageOf: (seat: Seat) => string,
  summary: GroupStatusSummary,
  check: CheckAccount,
): Promise<void> {
  const shown = due.filter(
    ({ seat, member }) =>
      !seat.group.is_solo && member.canonical_id === null && member.status === 'active',
  )
  const completed = new Set<string>()
  const named = shown.flatMap(({ seat, member: { id, group_id, stage_name, real_name } }) => {
    const found = real_name ? null : birthNameOf(pageOf(seat))
    if (found) completed.add(id)
    return found ? [{ id, group_id, stage_name, real_name: found }] : []
  })
  await saveMembers(supabase, named)

  const linked = []
  for (const { seat, member } of shown) {
    const { id, group_id, stage_name, links } = member
    const accounts = await newAccounts({ wikitext: pageOf(seat), links }, false, check)
    if (accounts.length === 0) continue
    completed.add(id)
    linked.push({
      id,
      group_id,
      stage_name,
      links: { ...(links as Record<string, string> | null), ...Object.fromEntries(accounts) },
    })
  }
  await saveMembers(supabase, linked)
  summary.completed = completed.size
}

type Profile = Pick<
  Database['public']['Tables']['members']['Row'],
  'birthday' | 'real_name' | 'links' | 'photo_url' | 'photo_source_key' | 'photo_credit'
>

/** La page qui reste reprend ce que l'autre savait et qu'elle n'avait pas. */
function inherited(kept: Profile | undefined, other: Profile | undefined): Partial<Profile> {
  if (!kept || !other) return {}
  const { photo_url, photo_source_key, photo_credit } = other
  return {
    ...(!kept.birthday && other.birthday ? { birthday: other.birthday } : {}),
    ...(!kept.real_name && other.real_name ? { real_name: other.real_name } : {}),
    ...(!kept.links && other.links ? { links: other.links } : {}),
    ...(!kept.photo_url && photo_url ? { photo_url, photo_source_key, photo_credit } : {}),
  }
}

type SeatedGroup = PlaceGroup & {
  name: string
  wiki_page: string | null
  members: (KnownGroup['members'][number] & { canonical_id: string | null })[]
}

/** Un soliste porte le nom de sa page ; un membre, la page que cite son groupe. */
function seatsOf(group: SeatedGroup, page: WikiLead | undefined): Seat[] {
  const seat = (member: SeatedGroup['members'][number], wikiPage: string): Seat => ({
    id: member.id,
    canonical_id: member.canonical_id,
    status: member.status,
    on_hiatus: member.on_hiatus,
    birthday: member.birthday,
    page: wikiPage,
    group,
  })
  if (group.is_solo) {
    // Sans image, sa page n'est pas publiée : l'y renvoyer la ferait disparaître.
    if (!group.image_url) return []
    return group.members.slice(0, 1).map((member) => seat(member, group.wiki_page ?? group.name))
  }
  // Une fiction donne des personnages : « [[Kaede|Karin]] » d'IRION joue Karin. Le mot seul ne
  // suffit pas : les clips de GFRIEND racontent « a fictional universe ».
  if (!page || /\{\{\s*Fictional\b/i.test(page.wikitext)) return []
  const listed = (['current', 'inactive', 'former'] as const).flatMap((field) =>
    membersIn(page.wikitext, field),
  )
  return pairUp(group.members, listed).map(([member, { page: wikiPage }]) => seat(member, wikiPage))
}

/**
 * Chacun sa place, les noms exacts d'abord. « Jang Hyeri », ancienne de Girl's Day, passait pour
 * Hyeri : la même fiche écrite deux fois d'un coup, et la base refusait tout le lot (2027-01-02).
 */
function pairUp<M extends Pick<KnownGroup['members'][number], 'stage_name' | 'real_name'>>(
  members: readonly M[],
  listed: readonly Listed[],
): [M, Listed][] {
  const free = new Set(members)
  const pairs: [M, Listed][] = []
  const seated = new Set<Listed>()
  for (const isHer of [
    (member: M, names: readonly string[]) =>
      names.some((name) => normalize(name) === normalize(member.stage_name)),
    isMember,
  ]) {
    for (const one of listed) {
      if (seated.has(one)) continue
      const member = [...free].find((candidate) => isHer(candidate, one.names))
      if (!member) continue
      free.delete(member)
      seated.add(one)
      pairs.push([member, one])
    }
  }
  return pairs
}
