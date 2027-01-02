import type { SupabaseClient } from '@supabase/supabase-js'
import { sharedCache } from '@/lib/cache'
import { createPublicClient } from '@/lib/supabase/public'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { kstToUtcISO, localDayKey } from './date'
import type { GroupedUpcomingEvent } from './grouping'
import type { Database } from '@/types/database'

// Génère les events "anniversaire" à la volée (pas de table dédiée) :
// - anniversaire de debut des groupes,
// - anniversaire (birthday) des membres,
// pour les occurrences à venir dans une fenêtre de `days` jours.

/** Un anniversaire se lit comme n'importe quel event, avec un visage en plus. */
export type BirthdayEvent = GroupedUpcomingEvent

interface AnnivGroup {
  id: string
  slug: string
  artist_slug: string | null
  name: string
  color_hex: string | null
  image_url: string | null
  image_landscape: string | null
  banner_url: string | null
  debut_date: string | null
  disbanded_on?: string | null
  is_solo: boolean
  discreet?: boolean
}
interface AnnivMember {
  id?: string
  group_id: string
  slug: string | null
  stage_name: string
  birthday: string | null
  photo_url: string | null
  /** Rempli : la fiche d'une personne qui a la sienne ailleurs, et l'adresse de celle-ci. */
  canonical_id?: string | null
  canonical?: { slug: string | null } | null
}

const normName = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]/g, '')

// Un soliste est presque toujours 2 rows `members` : membre de son groupe ET
// membre de son propre groupe solo (Hwasa/MAMAMOO + solo Hwasa, Lisa/BLACKPINK
// + solo Lisa…). Même personne → un seul anniversaire (retour de Rudy). Dédup
// par (nom normalisé + birthday), en PRÉFÉRANT la row du groupe non-solo
// (« Hwasa — 30 » est plus parlant que le « 30 » nu du groupe solo), puis celle de
// son groupe d'origine : Kaede est de tripleS avant d'être de Moon ou d'Aria. Une fiche
// rattachée à une autre est la même personne, même sous un autre nom : YoungJun chez NND
// est « Youn Young Jun » chez hrtz.wav. Entre deux groupes où il n'est « que » membre : celui
// qui existe encore, puis le plus ancien. Kai est d'EXO avant d'être de SuperM.
// Il garde la liste de tous ses groupes : qui n'en suit qu'un doit le voir aussi.
type Person = AnnivMember & { homes: string[] }

function dedupePersons(members: AnnivMember[], groupById: Map<string, AnnivGroup>): Person[] {
  const rank = (m: AnnivMember) => {
    const group = groupById.get(m.group_id)
    const place = group?.is_solo ? 2 : m.canonical_id ? 1 : 0
    return `${place} ${group?.disbanded_on ? 1 : 0} ${group?.debut_date ?? '9999'}`
  }
  const bestBy = (rows: readonly Person[], keyOf: (m: Person) => string) => {
    const best = new Map<string, Person>()
    for (const m of rows) {
      const cur = best.get(keyOf(m))
      const kept = !cur || rank(m) < rank(cur) ? m : cur
      best.set(keyOf(m), { ...kept, homes: [...(cur?.homes ?? []), ...m.homes] })
    }
    return [...best.values()]
  }
  const known = members.flatMap((m) => {
    const group = groupById.get(m.group_id)
    return m.birthday && group ? [{ ...m, homes: [group.slug] }] : []
  })
  const byName = (m: AnnivMember) => `${normName(m.stage_name)}|${m.birthday}`
  return bestBy(bestBy(known, byName), (m) => m.canonical_id ?? m.id ?? byName(m))
}

function parseMonthDay(dateStr: string): { month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr)
  if (!m) return null
  return { month: Number(m[2]), day: Number(m[3]) }
}

// Prochaine occurrence (mois/jour) à partir d'aujourd'hui (KST), en jours d'écart.
function nextOccurrence(
  md: { month: number; day: number },
  today: { y: number; m: number; d: number },
): { y: number; month: number; day: number; diff: number } {
  const passed = md.month < today.m || (md.month === today.m && md.day < today.d)
  const y = passed ? today.y + 1 : today.y
  const diff =
    (Date.UTC(y, md.month - 1, md.day) - Date.UTC(today.y, today.m - 1, today.d)) / 86_400_000
  return { y, month: md.month, day: md.day, diff }
}

const yearOf = (s: string) => {
  const m = /^(\d{4})/.exec(s)
  return m ? Number(m[1]) : null
}

// « Karina — 27 ». Plus de « turns » (Rudy : le nom et l'âge suffisent). Un
// soliste garde son nom : « 31 » seul ne disait rien hors de sa propre page.
function annivTitle(stageName: string, age: number | null): string {
  return age && age > 0 ? `${stageName} — ${age}` : `${stageName} — birthday`
}

/**
 * Dans une notification ou l'agenda du téléphone, rien n'écrit « Anniversaire » à côté :
 * « aespa — Karina — 27 » ne disait pas de quoi il s'agit. « 🎂 Karina (aespa) — 27 ».
 */
export function birthdayLabel(title: string, group: string | null | undefined): string {
  const [name, age] = title.split(' — ')
  const who = group && group !== name ? `${name} (${group})` : name
  return /^\d+$/.test(age) ? `🎂 ${who} — ${age}` : `🎂 ${who}`
}

function birthdayEvent(
  m: Person,
  g: AnnivGroup,
  on: { year: number; month: number; day: number },
  id: string,
): BirthdayEvent {
  const birthYear = yearOf(m.birthday!)
  const homes = m.homes.filter((slug) => slug !== g.slug)
  return {
    ...(homes.length > 0 && { homes }),
    id,
    group_id: g.id,
    // Sa page à lui (cf. `eventHref`), et droit à la bonne quand il en a une en solo.
    slug: m.canonical?.slug ?? m.slug,
    title: annivTitle(m.stage_name, birthYear ? on.year - birthYear : null),
    singers: null,
    photo_url: m.photo_url,
    type: 'anniversary',
    start_at: kstToUtcISO(on.year, on.month - 1, on.day, 0, 0),
    end_at: null,
    status: 'confirmed',
    episode_number: null,
    source_url: null,
    stage_url: null,
    teaser_url: null,
    apple_music_id: null,
    apple_music_world_id: null,
    groups: {
      slug: g.slug,
      artist_slug: g.artist_slug,
      name: g.name,
      color_hex: g.color_hex,
      image_url: g.image_url,
      image_landscape: g.image_landscape,
      banner_url: g.banner_url,
      debut_date: null,
      discreet: g.discreet ?? false,
    },
  }
}

/** Fonction pure (testable) : génère les anniversaires à venir dans la fenêtre. */
export function generateAnniversaries(
  groups: AnnivGroup[],
  members: AnnivMember[],
  opts: { todayKey: string; days: number },
): BirthdayEvent[] {
  const [ty, tm, td] = opts.todayKey.split('-').map(Number)
  const today = { y: ty, m: tm, d: td }
  const groupById = new Map(groups.map((g) => [g.id, g]))
  const out: BirthdayEvent[] = []

  // Note : les "Debut anniversary" ne sont volontairement plus générés (peu
  // d'intérêt côté commu k-pop). On garde `groups.debut_date` en DB pour des
  // stats futures, mais on ne pollue plus le flux d'events avec ça.
  for (const m of dedupePersons(members, groupById)) {
    const g = groupById.get(m.group_id)!
    const md = parseMonthDay(m.birthday!)
    if (!md) continue
    const occ = nextOccurrence(md, today)
    if (occ.diff < 0 || occ.diff > opts.days) continue
    out.push(
      birthdayEvent(
        m,
        g,
        { year: occ.y, month: occ.month, day: occ.day },
        `anniv-bday-${m.group_id}-${m.stage_name}`,
      ),
    )
  }
  return out.sort((a, b) => a.start_at.localeCompare(b.start_at))
}

/**
 * Membres dont l'anniversaire peut devenir un event : ACTIFS et datés.
 *
 * - `status='active'` : sans lui, la page groupe rangeait quelqu'un en
 *   « Former & pre-debut » pendant que le calendrier annonçait son
 *   anniversaire comme un event à venir du groupe. Pire pour un membre
 *   `deceased`. Un soliste `former` dans son groupe reste couvert par sa row
 *   solo, que `dedupePersons` sait choisir.
 * - paginé : 1218 membres actifs et un plafond PostgREST à 1000 — la requête
 *   non bornée coupait 121 des 679 anniversaires du calendrier, sans erreur.
 */
export async function fetchActiveMembersWithBirthday(
  supabase: SupabaseClient<Database>,
  groupIds: string[],
): Promise<AnnivMember[]> {
  if (groupIds.length === 0) return []
  return fetchAllRows<AnnivMember>((from, to) =>
    supabase
      .from('members')
      .select(
        'id, group_id, slug, stage_name, birthday, photo_url, canonical_id, canonical:canonical_id(slug)',
      )
      .eq('status', 'active')
      .not('birthday', 'is', null)
      .in('group_id', groupIds)
      .order('id')
      .range(from, to),
  )
}

/** Anniversaires à venir pour des groupes suivis, prêts à fusionner au feed.
 * `timeZone` = fuseau du viewer : « aujourd'hui » est SON jour civil — un
 * anniversaire du 17 doit rester visible toute la journée du 17 à Paris, pas
 * disparaître à 17 h quand Séoul passe au 18 (dates pures, cf. eventDayKey). */
export async function getUpcomingAnniversaries(
  groupIds: string[],
  days = 90,
  timeZone = 'Asia/Seoul',
): Promise<BirthdayEvent[]> {
  if (groupIds.length === 0) return []
  const supabase = createPublicClient()
  const [{ data: groups }, members] = await Promise.all([
    supabase
      .from('groups')
      .select(
        'id, slug, artist_slug, name, color_hex, image_url, image_landscape, banner_url, debut_date, disbanded_on, is_solo, discreet',
      )
      .in('id', groupIds),
    fetchActiveMembersWithBirthday(supabase, groupIds),
  ])
  return generateAnniversaries(groups ?? [], members, {
    todayKey: localDayKey(new Date().toISOString(), timeZone),
    days,
  })
}

/**
 * Anniversaires à venir sur TOUT le roster actif.
 *
 * Le bloc « Birthdays this week » ne lisait que les groupes suivis, et se
 * masquait sinon. Or la home connectée est la seule surface qui le monte, et
 * un compte sans follow n'y voyait rien — le bloc était donc invisible pour
 * presque tout le monde.
 *
 * L'objection d'origine (« le bloc global serait du bruit, ~20 par semaine »)
 * visait le PIRE cas : mesuré le 2026-08-23 sur 604 personnes datées, la
 * moyenne est de **11,4 par semaine**, minimum 1, et 7 sur les 7 prochains
 * jours. Plafonné à 5 lignes, c'est un bloc ordinaire, pas un déluge.
 */
export async function getUpcomingAnniversariesAll(
  days = 7,
  timeZone = 'Asia/Seoul',
): Promise<BirthdayEvent[]> {
  return everyBirthdayFrom(localDayKey(new Date().toISOString(), timeZone), days)
}

/** La même réponse pour tous ceux qui vivent ce jour. */
const everyBirthdayFrom = sharedCache(
  async (todayKey: string, days: number): Promise<BirthdayEvent[]> => {
    const first = Date.parse(todayKey)
    const monthOf = (day: number) => new Date(first + day * 86_400_000).getUTCMonth() + 1
    const { groups, members } = await bornIn([
      ...new Set(Array.from({ length: days + 1 }, (_, day) => monthOf(day))),
    ])
    const active = groups.filter(
      (g) => !g.disbanded_on && !g.discreet && g.confidence !== 'candidate',
    )
    return generateAnniversaries(active, members, { todayKey, days })
  },
  ['every-birthday-from'],
  { revalidate: 86_400, tags: ['groups', 'members'] },
)

/**
 * Ceux qui sont nés ces mois-là, chacun avec son groupe. Relire tous les membres et tous les
 * artistes prenait 270 Ko pour chaque mois du calendrier, sur les 5 Go offerts par mois.
 */
async function bornIn(months: number[]) {
  const rows = await fetchAllRows((from, to) =>
    createPublicClient()
      .from('members')
      .select(
        'id, group_id, slug, stage_name, birthday, photo_url, canonical_id, canonical:canonical_id(slug), groups!inner(id, slug, artist_slug, name, color_hex, image_url, image_landscape, banner_url, debut_date, is_solo, discreet, disbanded_on, confidence, part_of)',
      )
      .eq('status', 'active')
      .in('birth_month', months)
      .order('id')
      .range(from, to),
  )
  // Jimin a quitté AOA, pas AOA Black, qui n'existe plus : son anniversaire n'est à personne.
  const members = rows.filter(({ groups }) => groups.part_of === null)
  const groups = new Map(members.map(({ groups }) => [groups.id, groups]))
  return { members, groups: [...groups.values()] }
}

/**
 * Nombre d'anniversaires à venir (fenêtre `days`) par group_id — compteur
 * « N upcoming » du bloc My groups (les anniversaires y étaient oubliés).
 *
 * Dérivé de `getUpcomingAnniversaries`, pas recalculé : la version parallèle
 * comptait une ligne `members` par row, sans passer par `dedupePersons`, donc
 * un soliste présent dans son groupe ET dans son groupe solo comptait DEUX
 * fois — le compteur annonçait un anniversaire de plus que la liste juste en
 * dessous. Un compteur et sa liste doivent sortir de la même fonction.
 */
export async function getUpcomingAnniversaryCountsByGroup(
  groupIds: string[],
  days = 90,
  timeZone = 'Asia/Seoul',
): Promise<Map<string, number>> {
  if (groupIds.length === 0) return new Map()
  const counts = new Map<string, number>()
  for (const a of await getUpcomingAnniversaries(groupIds, days, timeZone)) {
    if (!a.group_id) continue
    counts.set(a.group_id, (counts.get(a.group_id) ?? 0) + 1)
  }
  return counts
}

/** Anniversaires (birthdays) tombant dans un mois donné — pour le calendrier. */
export const getAnniversariesForMonth = sharedCache(
  async (year: number, month: number): Promise<BirthdayEvent[]> => {
    const { groups, members } = await bornIn([month])
    // Un groupe séparé ne fête plus que pour qui le suit : la colonne de l'accueil l'écarte déjà.
    const groupById = new Map(
      groups.map((g) => [g.id, { ...g, discreet: g.discreet || g.disbanded_on !== null }]),
    )
    const out: BirthdayEvent[] = []
    // Dédup soliste/membre (cf. generateAnniversaries) : une personne = un anniv.
    for (const m of dedupePersons(members, groupById)) {
      const g = groupById.get(m.group_id)!
      const md = parseMonthDay(m.birthday!)
      if (!md || md.month !== month) continue
      out.push(
        birthdayEvent(
          m,
          g,
          { year, month: md.month, day: md.day },
          `anniv-bday-${m.group_id}-${m.stage_name}-${year}`,
        ),
      )
    }
    return out
  },
  ['birthdays-of-month'],
  { revalidate: 86_400, tags: ['groups', 'members'] },
)
