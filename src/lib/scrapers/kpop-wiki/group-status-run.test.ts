import { beforeEach, expect, it, vi } from 'vitest'
import { fakeDb } from '../../../../tests/helpers/fake-db'
import type { WikiLead } from './client'
import { refreshGroupStatus } from './group-status'

const leads = vi.hoisted(() => new Map<string, WikiLead>())
vi.mock('./client', () => ({
  fetchLeads: async (titles: string[]) =>
    new Map(titles.flatMap((title) => (leads.has(title) ? [[title, leads.get(title)!]] : []))),
}))

const page = (title: string, fields: Record<string, string>, asked = title) =>
  leads.set(asked, {
    title,
    categories: [],
    wikitext: `{{Infobox musical artist\n${Object.entries(fields)
      .map(([key, value]) => `| ${key} = ${value}`)
      .join('\n')}\n}}`,
  })
const group = (id: string, name: string, debut_date: string | null, more = {}) => ({
  id,
  slug: id,
  name,
  is_solo: false,
  debut_date,
  disbanded_on: null as string | null,
  on_hiatus: false,
  name_aliases: [] as string[],
  other_names: [] as string[],
  agency: null as string | null,
  fandom_name: null as string | null,
  wiki_page: null as string | null,
  image_url: 'https://example.com/a.webp' as string | null,
  ...more,
})
const member = (id: string, group_id: string, stage_name: string, more = {}) => ({
  id,
  group_id,
  slug: id,
  stage_name,
  real_name: null as string | null,
  birthday: null as string | null,
  status: 'active',
  on_hiatus: false,
  canonical_id: null as string | null,
  photo_url: null as string | null,
  links: null as Record<string, string> | null,
  ...more,
})

const OFCORE = {
  name: "OF'CORE",
  formerly: 'NWH:I (뉴이) {{small|(2025–2026)}}',
  debut: 'October 24, 2025',
  years: '2025–present',
  current: "* [[Mariam]]\n* [[Rina (OF'CORE)|Rina]]",
}

beforeEach(() => leads.clear())

it('un passage complet : séparé, renommé, relié, et rien de plus au passage suivant', async () => {
  leads.set('Verivery', { title: 'Verivery', categories: [], wikitext: '' })
  page('VERIVERY', { debut: 'January 9, 2019', years: '2018–present', current: '* [[Kangmin]]' })
  page('UNIS', { debut: 'March 27, 2024', disbanded: 'September 26, 2026', years: '2024–2026' })
  page("OF'CORE", OFCORE, 'NWH:I')
  page('Seventeen', {
    debut: 'May 26, 2015',
    years: '2015–present',
    current: '* [[The8]]',
    inactive: '* [[Vernon (SEVENTEEN)|Vernon]]',
  })
  page('V8', {
    debut: 'June 29, 2026',
    years: '2026–present',
    current: '* [[The8]]',
    inactive: '* [[Vernon (SEVENTEEN)|Vernon]]',
  })

  const groups = [
    group('verivery', 'Verivery', '2019-01-09'),
    group('unis', 'UNIS', '2024-03-27'),
    group('nwh-i', 'NWH:I', '2025-10-24'),
    group('v8', 'V8', '2026-06-29'),
    group('seventeen', 'Seventeen', '2015-05-26'),
  ]
  const members = [
    member('kangmin', 'verivery', 'Kangmin'),
    member('nana', 'unis', 'Nana'),
    member('mariam', 'nwh-i', 'Mariam'),
    member('v8-the8', 'v8', 'The8'),
    member('svt-the8', 'seventeen', 'The8', { birthday: '1997-11-07' }),
    member('svt-vernon', 'seventeen', 'Vernon', { on_hiatus: true }),
    member('v8-vernon', 'v8', 'Vernon', { on_hiatus: true }),
  ]
  const db = fakeDb({ groups, members })
  const first = await refreshGroupStatus(db)

  expect(first).toMatchObject({
    checked: 5,
    found: 5,
    disbanded: ['UNIS'],
    renamed: ["NWH:I → OF'CORE"],
    joined: ['Rina (NWH:I)'],
    linked: 2,
    missing: [],
  })
  expect(groups[0].wiki_page).toBe('VERIVERY')
  expect(groups[1].disbanded_on).toBe('2026-09-26')
  // L'ancien nom reste reconnu dans les titres et les programmes.
  expect(groups[2]).toMatchObject({ name: "OF'CORE", slug: 'nwh-i', name_aliases: ['NWH:I'] })
  // La fiche du groupe d'origine reste la page de la personne.
  expect(members.find(({ id }) => id === 'v8-the8')?.canonical_id).toBe('svt-the8')
  expect(members.find(({ id }) => id === 'svt-the8')?.canonical_id).toBeNull()

  page("OF'CORE", OFCORE)
  // Comme la base : une fiche ajoutée reçoit ses valeurs par défaut.
  members.forEach((m, i) =>
    Object.assign(m, member(m.slug, m.group_id, m.stage_name), { ...members[i] }),
  )
  expect(await refreshGroupStatus(db)).toMatchObject({
    disbanded: [],
    renamed: [],
    joined: [],
    left: [],
    linked: 0,
  })
})

it('une arrivée est reliée dans le même passage : ShiOn chez tripleS, et celle d’Aura', async () => {
  const lineup = '* [[SeoYeon (tripleS)|SeoYeon]]\n* [[ShiOn (tripleS)|ShiOn]]'
  page('tripleS', { debut: 'February 13, 2023', years: '2022–present', current: lineup })
  page('Aura', { debut: 'December 11, 2026', years: '2026–present', current: lineup })
  const groups = [group('triples', 'tripleS', '2023-02-13'), group('aura', 'Aura', '2026-12-11')]
  const members = [
    member('seoyeon', 'triples', 'SeoYeon'),
    member('aura-seoyeon', 'aura', 'SeoYeon', { canonical_id: 'seoyeon' }),
    member('aura-shion', 'aura', 'ShiOn'),
  ]
  leads.set('ShiOn (tripleS)', {
    title: 'ShiOn (tripleS)',
    categories: [],
    wikitext: '| birth_date = {{Birth date and age|2006|04|03}}',
  })
  const defaults = { members: { status: 'active', canonical_id: null, birthday: null } }
  const result = await refreshGroupStatus(fakeDb({ groups, members }, defaults))
  expect(result).toMatchObject({ joined: ['ShiOn (tripleS)'], linked: 1 })
  const arrived = members.find(({ slug }) => slug === 'triples-shion')
  expect(members.find(({ id }) => id === 'aura-shion')?.canonical_id).toBe(arrived?.id)
  // Sans date de naissance, elle n'aurait pas d'anniversaire dans le calendrier.
  expect(arrived?.birthday).toBe('2006-04-03')
})

it('un soliste reprend la fiche de son groupe, s’il est publié', async () => {
  page('ZEROBASEONE', {
    debut: 'July 10, 2023',
    years: '2023–present',
    current: '* [[Kim Ji Woong|Jiwoong]]\n* [[Mark Lee|Mark]]',
  })
  const solo = (name: string, more = {}) =>
    group(`solo-${name}`, name, null, { is_solo: true, ...more })
  const groups = [
    group('zb1', 'ZEROBASEONE', '2023-07-10'),
    solo('Kim Ji Woong'),
    solo('Mark Lee', { image_url: null }),
  ]
  const members = [
    member('jiwoong', 'zb1', 'Jiwoong', { birthday: '1998-12-14', photo_url: 'zb1.webp' }),
    member('mark', 'zb1', 'Mark'),
    member('solo-jiwoong', 'solo-Kim Ji Woong', 'Kim Ji Woong'),
    member('solo-mark', 'solo-Mark Lee', 'Mark Lee'),
  ]
  expect(await refreshGroupStatus(fakeDb({ groups, members }))).toMatchObject({ linked: 1 })
  expect(members[0].canonical_id).toBe('solo-jiwoong')
  expect(members[1].canonical_id).toBeNull()
  expect(members[2]).toMatchObject({ birthday: '1998-12-14', photo_url: 'zb1.webp' })
})

it('agence et fandom : les groupes, et les solistes dont la page est connue', async () => {
  page('ONF', { debut: 'August 2, 2017', years: '2017–present', label: '[[WM Entertainment]]' })
  page('UNIS', {
    debut: 'March 27, 2024',
    disbanded: 'September 26, 2026',
    label: '[[F&F Entertainment]] {{small|(2024–2026)}}',
  })
  page('IU', { agency: '[[EDAM Entertainment]]', fandom: 'Uaena (유애나)' })
  page('Jay', { agency: '[[Celle d’un autre]]' })
  const groups = [
    group('onf', 'ONF', '2017-08-02'),
    // Séparé dans ce même passage : il garde sa dernière agence.
    group('unis', 'UNIS', '2024-03-27', { agency: 'F&F Entertainment' }),
    group('iu', 'IU', null, { is_solo: true, wiki_page: 'IU' }),
    group('jay', 'Jay', null, { is_solo: true }),
  ]
  const members = [member('hyojin', 'onf', 'Hyojin'), member('nana', 'unis', 'Nana')]
  expect(await refreshGroupStatus(fakeDb({ groups, members }))).toMatchObject({
    disbanded: ['UNIS'],
    agencies: ['ONF : — → WM Entertainment', 'IU : — → EDAM Entertainment'],
    fandoms: ['IU : Uaena'],
  })
  expect(groups[3].agency).toBeNull()
})

// Deux tiers des membres n'avaient ni vrai nom ni compte sur leur page.
it('la fiche d’un membre gagne son vrai nom et ses comptes, sauf s’il a quitté le métier', async () => {
  const profile = (name: string, birth_name: string, sns: string) =>
    page(name, { birth_name, sns, birth_date: '{{Birth date and age|2000|4|11}}' })
  page('aespa', {
    debut: 'November 17, 2020',
    years: '2020–present',
    current: '* [[Karina (aespa)|Karina]]\n* [[Winter (aespa)|Winter]]',
    former: '* [[Une ancienne]]',
  })
  profile('Karina (aespa)', 'Yu Ji-min (유지민)', '{{Instagram|katarinabluu}}')
  profile('Winter (aespa)', 'Kim Min-jeong', '{{Instagram|imwinter}}')
  profile('Une ancienne', 'Park Ji-a', '{{Instagram|vie_privee}}')
  const groups = [group('aespa', 'aespa', '2020-11-17')]
  const links = { instagram: 'https://www.instagram.com/imwinter/' }
  const known = { birthday: '2000-04-11', other_names: [] as string[] }
  const members = [
    member('00000001-k', 'aespa', 'Karina', known),
    // Ce qu'on sait déjà ne bouge pas.
    member('00000002-w', 'aespa', 'Winter', { ...known, real_name: 'Kim Minjeong', links }),
    member('00000003-a', 'aespa', 'Une ancienne', { ...known, status: 'former' }),
  ]
  const passes = []
  // Un septième des fiches par jour : en une semaine, toutes sont relues.
  for (const day of ['04', '05', '06', '07', '08', '09', '10']) {
    vi.setSystemTime(`2027-01-${day}T03:00:00Z`)
    passes.push((await refreshGroupStatus(fakeDb({ groups, members }))).completed)
  }
  vi.useRealTimers()
  expect(passes.reduce((sum, n) => sum + n)).toBe(1)
  expect(members.map(({ real_name, links }) => [real_name, links])).toEqual([
    ['Yu Ji-min', { instagram: 'https://www.instagram.com/katarinabluu' }],
    ['Kim Minjeong', links],
    [null, null],
  ])
})

it('une fiction donne des personnages : IRION n’est pas tripleS', async () => {
  page('tripleS', { debut: 'February 13, 2023', years: '2023–present', current: '* [[Kaede]]' })
  page('IRION', {
    debut: 'July 19, 2026',
    years: '2026 {{small|(actual)}}',
    current: '* Annie\n* [[Kaede|Karin]]\n}}\nIRION is a fictional project girl group.',
  })
  const groups = [group('triples', 'tripleS', '2023-02-13'), group('irion', 'IRION', '2026-07-19')]
  const members = [member('kaede', 'triples', 'Kaede'), member('karin', 'irion', 'Karin')]
  expect(await refreshGroupStatus(fakeDb({ groups, members }))).toMatchObject({ linked: 0 })
})

// « Slow It Down » est signé « [[Felix]] » : sans sa page, rien ne disait que c'est le nôtre.
it('retient la page de chaque membre, telle que son groupe la cite', async () => {
  page('NCT DREAM', { debut: 'August 24, 2016', current: '* [[Renjun]]\n* [[Mark Lee|Mark]]' })
  const members = [
    member('renjun', 'nct', 'RENJUN'),
    member('mark', 'nct', 'Mark', { wiki_page: 'Mark (NCT)' }),
    member('someone', 'nct', 'Someone', { wiki_page: 'Someone' }),
  ]
  await refreshGroupStatus(fakeDb({ groups: [group('nct', 'NCT DREAM', '2016-08-24')], members }))
  expect(members.map((one) => (one as { wiki_page?: string }).wiki_page)).toEqual([
    'Renjun',
    'Mark Lee',
    // Parti : sa dernière page connue reste.
    'Someone',
  ])
})

/** « 카리나 » ne trouvait personne, et « 에이비식스브랜뉴보이즈 » n'était le nom de personne. */
it('apprend les noms coréens et japonais, sauf celui d’un autre', async () => {
  page('aespa', {
    hangul: '에스파<br>미녀 {{small|(pre-debut)}}',
    katakana: 'エスパ',
    debut: 'November 17, 2020',
    current: '* [[Karina (aespa)|Karina]]\n* [[Winter (aespa)|Winter]]',
  })
  page('BIBI', { hangul: '비비', debut: 'May 15, 2019', current: '* [[Karina (aespa)|Karina]]' })
  const person = (title: string, wikitext: string) =>
    leads.set(title, { title, categories: [], wikitext })
  person('Karina (aespa)', "'''Karina''' (Korean: 카리나; Japanese: カリナ) is a singer")
  // Une page devenue muette n'efface pas ce qu'on savait.
  person('Winter (aespa)', "'''Winter''' is a singer")

  const groups = [
    group('aespa', 'aespa', '2020-11-17', { name_aliases: ['에스파'] }),
    group('bibi', 'BIBI', '2019-05-15'),
    group('vivi', 'ViVi', null, { is_solo: true, name_aliases: ['비비'] }),
  ]
  const members = [
    member('karina', 'aespa', 'Karina', { other_names: null }),
    member('00000002-w', 'aespa', 'Winter', { other_names: ['윈터'] }),
  ]
  const first = await refreshGroupStatus(fakeDb({ groups, members }))
  expect(first.named).toBe(2)
  expect(groups.map(({ name_aliases, other_names }) => [name_aliases, other_names])).toEqual([
    [['에스파'], ['エスパ']],
    [[], []],
    [['비비'], []],
  ])
  expect(members.map((m) => (m as { other_names?: string[] }).other_names)).toEqual([
    ['카리나', 'カリナ'],
    ['윈터'],
  ])
  expect((await refreshGroupStatus(fakeDb({ groups, members }))).named).toBe(0)
})
