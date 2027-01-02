import { singerOf } from '@/lib/events/listen'
import { slugify } from '@/lib/events/slug'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'
import type { Database, Json } from '@/types/database'
import { parseBirthdayFromWikitext } from './debuts/fandom-birthdays'
import { moveEvents } from './debuts/member-events'
import { bearsName, namesSoloist, normalize, withoutSong } from './group-match'
import { fetchLeads } from './kpop-wiki/client'
import { isMember, membersIn } from './kpop-wiki/group-status'
import {
  deservesPage,
  instagramOf,
  birthNameOf,
  namesOf,
  soloCareer,
  type SoloCareer,
} from './kpop-wiki/solo-career'
import { parseAgency, parseFandom } from './kpop-wiki/profile'
import { infoboxField } from './kpop-wiki/wikitext'

/** Le cron s'arrête à 300 secondes, et une page en demande une ou deux. */
const TIME_BUDGET_MS = 225_000

/**
 * Yujin : des chansons pour enfants, à huit ans. Seungri : Rudy n'en veut pas (2027-01-01). Yoochun,
 * Lee Jonghyun et Himchan : à lui de dire.
 */
const NOT_SOLOISTS = new Set([
  'Yujin (LATENCY)',
  'Seungri',
  'Park Yu Chun',
  'Lee Jong Hyun',
  'Him Chan',
])

/** La place d'une personne dans un groupe. La même personne peut en avoir plusieurs. */
interface Seat {
  id: string
  group_id: string
  stage_name: string
  real_name: string | null
  birthday: string | null
  slug: string | null
  canonical_id: string | null
  links: Json | null
  status: Database['public']['Enums']['member_status']
  photo_url: string | null
  photo_source_key: string | null
  photo_credit: Json | null
  groups: {
    name: string
    name_aliases: string[] | null
    is_solo: boolean
    discreet: boolean
    confidence: string
    wiki_page: string | null
    part_of: string | null
  }
}

interface Soloist {
  /** Sa page sur Kpop Wiki. */
  page: string
  wikitext: string
  career: SoloCareer
  /** La plus ancienne d'abord. */
  seats: Seat[]
}

export interface SoloistsResult {
  /** Membres dont la page a été lue. */
  read: number
  created: string[]
  /** Ceux que le prochain passage prendra. */
  waiting: string[]
  moved: number
  errors: string[]
}

const namesOfHome = ({ groups }: Seat) => [groups.name, ...(groups.name_aliases ?? [])]

const loadSeats = (supabase: ServiceClient): Promise<Seat[]> =>
  fetchAllRows((from, to) =>
    supabase
      .from('members')
      .select(
        'id, group_id, stage_name, real_name, birthday, slug, canonical_id, links, status, photo_url, photo_source_key, photo_credit, groups!inner(name, name_aliases, is_solo, discreet, confidence, wiki_page, part_of)',
      )
      .order('created_at')
      .order('id')
      .range(from, to),
  )

/** Les membres qui ont une carrière en solo, et pas encore leur page. */
async function findSoloists(
  seats: readonly Seat[],
  year: number,
  read = fetchLeads,
): Promise<{ read: number; found: Soloist[]; settled: Map<string, Seat[]> }> {
  const soloSeats = seats.filter(({ groups }) => groups.is_solo)
  const soloists = new Set(soloSeats.map(({ id }) => id))
  const taken = new Set(soloSeats.map(({ groups }) => groups.wiki_page))
  const hasPage = ({ id, canonical_id }: Seat) => soloists.has(canonical_id ?? id)
  const inGroups = seats.filter(({ groups }) => !groups.is_solo && !groups.part_of)

  // La page d'un groupe mène à celle de chaque membre, sous son nom exact : « Jung Kook ».
  const groupTitle = ({ groups }: Seat) => groups.wiki_page ?? groups.name
  const groupPages = await read([...new Set(inGroups.map(groupTitle))])
  const people = new Map<string, Seat[]>()
  for (const seat of inGroups) {
    const wikitext = groupPages.get(groupTitle(seat))?.wikitext ?? ''
    const lineup = (['current', 'inactive', 'former'] as const).flatMap((field) =>
      membersIn(wikitext, field),
    )
    const isNamed = (name: string) => normalize(name) === normalize(seat.stage_name)
    const listed =
      lineup.find(({ names }) => names.some(isNamed)) ??
      lineup.find(({ names }) => isMember(seat, names))
    if (listed) people.set(listed.page, [...(people.get(listed.page) ?? []), seat])
  }
  const settled = new Map([...people].filter(([, own]) => own.some(hasPage)))
  // Sans portrait, sa page ne serait pas publiée, et sa fiche y mènerait : introuvable, comme
  // Anthonny de TOZ. Le robot des images lui en cherche un.
  const hasPhoto = (seat: Seat) => seat.photo_url !== null
  for (const [page, own] of people)
    if (settled.has(page) || own.every(({ groups }) => groups.discreet) || !own.some(hasPhoto))
      people.delete(page)

  const pages = await read([...people.keys()], { whole: true })
  const found = [...people].flatMap(([asked, own]): Soloist[] => {
    const lead = pages.get(asked)
    if (!lead || taken.has(lead.title) || NOT_SOLOISTS.has(lead.title)) return []
    const birthday = parseBirthdayFromWikitext(lead.wikitext)
    const ours = own.flatMap((seat) => seat.birthday ?? [])
    // Une autre date de naissance : la page d'un homonyme.
    if (birthday && ours.length > 0 && !ours.includes(birthday)) return []
    // Déjà là sans qu'on sache que c'est lui : Gaho avait sa page avant KAVE.
    const names = namesOf(lead.title, lead.wikitext).map(normalize)
    const isHere = soloSeats.some(
      (solo) =>
        names.includes(normalize(solo.stage_name)) &&
        (!solo.birthday || !birthday || solo.birthday === birthday),
    )
    if (isHere) return []
    const career = soloCareer(lead.wikitext)
    const isKnownGroup = own.some(({ groups }) => groups.confidence === 'verified')
    if (!deservesPage(career, isKnownGroup, year)) return []
    return [{ page: lead.title, wikitext: lead.wikitext, career, seats: own }]
  })
  // Un disque annoncé pour l'an prochain passe avant ceux de cette année, et ainsi de suite.
  const volume = ({ career }: Soloist) => career.discs * 3 + career.singles
  return {
    settled,
    read: pages.size,
    found: found.toSorted((a, b) => b.career.lastYear - a.career.lastYear || volume(b) - volume(a)),
  }
}

/**
 * Est-ce son clip ? « NAYEON “POP!” M/V », « ITZY CHAERYEONG "Mine" M/V ». Pas celui du groupe
 * qui le montre (« NewJeans 'OMG' (HANNI ver.) »), ni un duo, qui reste au groupe.
 *
 * `homes` : les noms de ses groupes, en coréen aussi.
 */
export function isHisClip(
  title: string,
  names: readonly string[],
  homes: readonly string[],
): boolean {
  const credit = withoutSong(title)
  // « 정한×조슈아 », « JUN&THE8 », mais pas le « & » de &TEAM.
  const others = homes.reduce((text, home) => text.replaceAll(home, ' '), credit)
  if (/\sx\s|[×&]/i.test(others) || !namesSoloist(credit, names, homes)) return false
  const text = title.toLowerCase()
  const lower = (list: readonly string[]) => list.map((name) => name.toLowerCase())
  const firstOf = (list: readonly string[]) =>
    Math.min(...list.map((name) => text.indexOf(name)).filter((at) => at >= 0))
  const his = firstOf(lower(names))
  const group = firstOf(lower(homes))
  if (his <= group) return true
  // « [FAN PICK CAM 4K] hrtz.wav - RIAAN » : le passage du groupe, filmé sur lui.
  if (/cam\b|직캠/i.test(title)) return false
  // Entre le groupe et lui, seulement l'autre écriture du groupe : « Dreamcatcher(드림캐쳐) 한동 ».
  const between = lower(homes).reduce(
    (rest, home) => rest.replaceAll(home, ' '),
    text.slice(group, his),
  )
  return !/[\p{L}\p{N}]/u.test(between.replace(/\([^()]*\)/g, ' '))
}

/** Les noms que portent déjà les artistes du site, et lequel : deux « Mark », et aucun n'aurait eu son passage télé. */
type NameOwners = Map<string, string>

const ownNames = (
  owners: NameOwners,
  artist: { id: string; name: string; slug: string; name_aliases: string[] | null },
) => {
  for (const name of [artist.name, artist.slug, ...(artist.name_aliases ?? [])])
    owners.set(normalize(name), artist.id)
}

const loadEvents = (supabase: ServiceClient, groupIds: readonly string[]) =>
  fetchAllRows((from, to) =>
    supabase
      .from('events')
      .select('id, group_id, title, type, start_at, stage_title, groups!inner(name)')
      .in('group_id', groupIds)
      .in('type', ['mv', 'release', 'music_show'])
      .eq('hidden', false)
      .order('id')
      .range(from, to),
  )
type Event = Awaited<ReturnType<typeof loadEvents>>[number]

/** Ses sorties, ses clips et ses passages quittent la page du groupe. */
async function takeWhatIsHis(
  supabase: ServiceClient,
  soloistId: string,
  names: readonly string[],
  homes: readonly string[],
  events: readonly Event[],
): Promise<number> {
  const his = events.filter(({ title, type, stage_title, groups }) => {
    if (type === 'mv') return isHisClip(title, names, homes)
    if (type === 'music_show') return stage_title && isHisClip(stage_title, names, homes)
    const singer = singerOf(title, { name: groups.name, artist_slug: null })
    return singer !== null && singer.isMember && bearsName(names, singer.name)
  })
  if (his.length === 0) return 0

  // « Music Core » du 22 août était à la fois chez Oh My Girl et chez Mimi.
  const { data: stages, error } = await supabase
    .from('events')
    .select('start_at')
    .eq('group_id', soloistId)
    .eq('type', 'music_show')
  if (error) throw new Error(`ses passages : ${error.message}`)
  const known = new Set(stages.map(({ start_at }) => Date.parse(start_at)))
  const isTwice = ({ type, start_at }: Event) =>
    type === 'music_show' && known.has(Date.parse(start_at))
  const twice = his.filter(isTwice).map(({ id }) => id)
  if (twice.length > 0) {
    const { error } = await supabase.from('events').update({ hidden: true }).in('id', twice)
    if (error) throw new Error(`passages en double : ${error.message}`)
  }
  const failure = await moveEvents(
    supabase,
    soloistId,
    his.filter((event) => !isTwice(event)),
  )
  if (failure) throw new Error(`ses sorties : ${failure}`)
  return his.length
}

/**
 * Qui avait déjà sa page récupère ses fiches et ce qui est resté chez son groupe : « 미미 (오마이걸) - Bish Bash
 * Bosh » était chez Oh My Girl, faute de connaître son nom en coréen.
 */
async function settle(
  supabase: ServiceClient,
  settled: ReadonlyMap<string, Seat[]>,
  everyone: readonly Seat[],
  owners: NameOwners,
  read: typeof fetchLeads,
): Promise<number> {
  const pages = await read([...settled.keys()])
  const homeIds = [...settled.values()].flatMap((own) => own.map(({ group_id }) => group_id))
  const events = await loadEvents(supabase, [...new Set(homeIds)])
  const seatOf = new Map(everyone.map((seat) => [seat.id, seat]))
  let moved = 0
  for (const [page, own] of settled) {
    const solo = seatOf.get(own.find(({ canonical_id }) => canonical_id)?.canonical_id ?? '')
    const lead = pages.get(page)
    if (!solo?.groups.is_solo || !lead) continue
    // Mark était relié à sa page depuis NCT 127, pas depuis NCT DREAM.
    const apart = own.filter(({ canonical_id }) => !canonical_id).map(({ id }) => id)
    if (apart.length > 0) {
      const { error } = await supabase
        .from('members')
        .update({ canonical_id: solo.id })
        .in('id', apart)
      if (error) throw new Error(`fiches de ${solo.stage_name} : ${error.message}`)
    }
    const aliases = solo.groups.name_aliases ?? []
    const names = [
      ...[solo, ...own].map(({ stage_name }) => stage_name),
      ...aliases,
      ...namesOf(lead.title, lead.wikitext),
    ]
    const korean = names.find((name) => /^[가-힣 ]{2,}$/.test(name))
    const isFree = korean && !owners.has(normalize(korean)) && !isShared(korean, own, everyone)
    if (isFree) {
      const { error } = await supabase
        .from('groups')
        .update({ name_aliases: [...aliases, korean] })
        .eq('id', solo.group_id)
      if (error) throw new Error(`nom coréen de ${solo.stage_name} : ${error.message}`)
      owners.set(normalize(korean), solo.group_id)
    }
    const homes = new Set(own.map(({ group_id }) => group_id))
    moved += await takeWhatIsHis(
      supabase,
      solo.group_id,
      names,
      own.flatMap(namesOfHome),
      events.filter(({ group_id }) => homes.has(group_id)),
    )
  }
  return moved
}

/** Un autre membre du site porte-t-il ce nom ? */
const isShared = (name: string, own: readonly Seat[], everyone: readonly Seat[]) => {
  const ids = new Set(own.flatMap(({ id, canonical_id }) => [id, canonical_id ?? id]))
  return everyone.some(
    ({ id, stage_name, canonical_id }) =>
      normalize(stage_name) === normalize(name) && !ids.has(id) && !ids.has(canonical_id ?? id),
  )
}

/** « nayeon », ou « jaehyun-nct-127 » quand ils sont plusieurs Jaehyun. */
function freeSlug(
  name: string,
  { seats }: Soloist,
  taken: ReadonlySet<string>,
  everyone: readonly Seat[],
): string {
  const short = slugify(name)
  const slug =
    short && !taken.has(short) && !isShared(name, seats, everyone)
      ? short
      : slugify(`${name} ${seats[0].groups.name}`)
  if (!slug || taken.has(slug)) throw new Error('pas d’adresse libre')
  return slug
}

/**
 * Sa page part de la personne qu'on connaît déjà : sa naissance et sa photo sont recopiées. À
 * défaut, la date vient de la page où mène son groupe. Jamais d'une recherche par nom : un
 * homonyme avait donné la sienne à Jisoo.
 */
async function createSoloist(
  supabase: ServiceClient,
  soloist: Soloist,
  taken: Set<string>,
  owners: NameOwners,
  everyone: readonly Seat[],
): Promise<number> {
  const { page, wikitext, seats } = soloist
  const [seat] = seats
  const portrait = seats.find(({ photo_url }) => photo_url) ?? seat
  const names = [...new Set([...namesOf(page, wikitext), seat.stage_name])]
  const [name, ...others] = names
  const isOwned = (one: string) => owners.has(normalize(one))
  // « Minhyuk » seul peut être celui de MONSTA X : il ne désigne pas Lee Minhyuk.
  const aliases = others.filter(
    (other) =>
      normalize(other) !== normalize(name) && !isOwned(other) && !isShared(other, seats, everyone),
  )
  const slug = freeSlug(name, soloist, taken, everyone)
  taken.add(slug)
  const instagram = instagramOf(wikitext)
  const { data: group, error } = await supabase
    .from('groups')
    .insert({
      slug,
      // Comme le wiki : « Mark » est celui de NCT, l'autre est « Mark (GOT7) ».
      name: isOwned(name) ? `${name} (${seat.groups.name})` : name,
      name_aliases: aliases,
      is_solo: true,
      agency: parseAgency(infoboxField(wikitext, 'agency') ?? ''),
      fandom_name: parseFandom(infoboxField(wikitext, 'fandom') ?? '')?.name ?? null,
      image_url: portrait.photo_url,
      links: { ...(instagram ? { instagram } : {}), ...(seat.links as Record<string, string>) },
      wiki_page: page,
      confidence: 'monitored',
      discreet: false,
    })
    .select('id, name, slug, name_aliases')
    .single()
  if (error) throw new Error(`sa page : ${error.message}`)
  ownNames(owners, group)

  const { data: own, error: ownError } = await supabase
    .from('members')
    .insert({
      group_id: group.id,
      slug,
      stage_name: name,
      real_name: seats.find((s) => s.real_name)?.real_name ?? birthNameOf(wikitext),
      birthday:
        seats.find((s) => s.birthday)?.birthday ?? parseBirthdayFromWikitext(wikitext) ?? null,
      position: 'Soloist',
      // Jonghyun : ni âge, ni anniversaire annoncé.
      status: seats.some(({ status }) => status === 'deceased') ? 'deceased' : 'active',
      photo_url: portrait.photo_url,
      photo_source_key: portrait.photo_source_key,
      photo_credit: portrait.photo_credit,
    })
    .select('id')
    .single()
  if (ownError) {
    // Un « groupe » sans personne dedans n'a pas de page : le prochain passage recommence.
    await supabase.from('groups').delete().eq('id', group.id)
    throw new Error(`sa fiche : ${ownError.message}`)
  }

  // Sa place dans chaque groupe mène à sa page, jamais l'inverse.
  const ids = seats.map(({ id }) => id)
  for (const column of ['id', 'canonical_id'] as const) {
    const { error: linkError } = await supabase
      .from('members')
      .update({ canonical_id: own.id })
      .in(column, ids)
    if (linkError) throw new Error(`lien avec son groupe : ${linkError.message}`)
  }
  const events = await loadEvents(
    supabase,
    seats.map(({ group_id }) => group_id),
  )
  return takeWhatIsHis(supabase, group.id, names, seats.flatMap(namesOfHome), events)
}

/**
 * Donne sa page à chaque membre qui a sorti un disque seul. En août, 25 l'avaient reçue sur 103,
 * choisis parce que leurs clips étaient déjà là, et la suite n'avait jamais été faite : Nayeon,
 * Jungkook et V n'en avaient pas (2026-12-30).
 *
 * Ses clips sont cherchés par `recover-mvs`, deux heures plus tard, et son image par
 * `refresh-images`. Tout faire ici prenait cinq secondes par page : cent solistes, trois nuits.
 */
export async function addSoloists(
  supabase: ServiceClient,
  now: Date = new Date(),
  read = fetchLeads,
): Promise<SoloistsResult> {
  const deadline = Date.now() + TIME_BUDGET_MS
  const seats = await loadSeats(supabase)
  const artists = await fetchAllRows((from, to) =>
    supabase.from('groups').select('id, name, slug, name_aliases').order('id').range(from, to),
  )
  const taken = new Set([...artists, ...seats].flatMap(({ slug }) => slug ?? []))
  const owners: NameOwners = new Map()
  for (const artist of artists) ownNames(owners, artist)

  const { read: pages, found, settled } = await findSoloists(seats, now.getUTCFullYear(), read)
  const result: SoloistsResult = {
    read: pages,
    created: [],
    waiting: [],
    moved: 0,
    errors: [],
  }
  try {
    result.moved = await settle(supabase, settled, seats, owners, read)
  } catch (e) {
    result.errors.push(e instanceof Error ? e.message : String(e))
  }
  for (const soloist of found) {
    const [{ stage_name, groups: home }] = soloist.seats
    const label = `${stage_name} (${home.name})`
    if (Date.now() > deadline) {
      result.waiting.push(label)
      continue
    }
    try {
      result.moved += await createSoloist(supabase, soloist, taken, owners, seats)
      result.created.push(label)
    } catch (e) {
      result.errors.push(`${label} : ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  return result
}
