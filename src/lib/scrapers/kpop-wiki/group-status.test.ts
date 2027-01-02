import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeDb } from '../../../../tests/helpers/fake-db'
import {
  isSameGroup,
  memberChanges,
  newName,
  readStatus,
  refreshGroupStatus,
  type KnownGroup,
  type MemberChanges,
} from './group-status'

// Fiches RÉELLES de kpop.fandom.com, relevées le 2026-12-25.
const lead = (title: string, fields: Record<string, string>, categories: string[] = []) => ({
  title,
  categories,
  wikitext: `{{Infobox_musical_artist\n${Object.entries(fields)
    .map(([key, value]) => `| ${key} = ${value}`)
    .join('\n')}\n}}`,
})

const TODAY = '2026-12-25'
const VVS_GIRLS = lead(
  'VVS (girl group)',
  {
    name: 'VVS',
    debut: 'April 22, 2025',
    disbanded: 'October 10, 2026',
    years: '2021–2026',
    former: '* [[Lena (VVS)|Lena]]\n* [[Brittney]]\n* [[Rana (VVS)|Rana]]\n* [[Ilee]]',
  },
  ['2026 disbandments'],
)
const BESTIE = lead(
  'BESTie',
  {
    name: 'BESTie',
    debut: 'July 11, 2013',
    disbanded: 'c. 2018 {{small|(initial)}}',
    reformed: 'October 16, 2026',
    years: '2013–2018<br>2026–present',
    current: '* [[Kang Hye Yeon|Hyeyeon]]\n* [[U.Ji]]',
  },
  ['2018 disbandments', '2026 reformations'],
)

describe('readStatus', () => {
  it('une séparation datée, au jour ou à l’année', () => {
    expect(readStatus(VVS_GIRLS, TODAY).disbandedOn).toBe('2026-10-10')
    const triBe = lead('TRI.BE', { disbanded: 'c. 2025', years: '2020–2025' }, [
      '2025 disbandments',
    ])
    expect(readStatus(triBe, TODAY).disbandedOn).toBe('2025-12-31')
  })
  it('jamais dans l’avenir : BEWAVE, « c.2026 » lu en décembre 2026', () => {
    const bewave = lead('BEWAVE', { disbanded: 'c.2026', years: '2024–2026' })
    expect(readStatus(bewave, TODAY).disbandedOn).toBe(TODAY)
  })
  it('une catégorie suffit quand la fiche se tait', () => {
    expect(
      readStatus(lead('X', { years: '2023–2025' }, ['2025 disbandments']), TODAY).disbandedOn,
    ).toBe('2025-12-31')
  })
  it('un groupe reformé est en activité : BESTie, HEARTSTEEL', () => {
    expect(readStatus(BESTIE, TODAY)).toEqual({
      disbandedOn: null,
      onHiatus: false,
      reformed: true,
    })
    const heartsteel = lead('HEARTSTEEL', { years: '2023; 2026' }, ['2023 disbandments'])
    expect(readStatus(heartsteel, TODAY).disbandedOn).toBeNull()
  })
  it('reformé puis séparé de nouveau : la dernière date compte (I.O.I, DUSTIN)', () => {
    const ioi = lead(
      'I.O.I',
      {
        disbanded: 'January 29, 2017 (initial)\nDecember 30, 2026',
        reformed: 'February 23, 2026',
        years: '2016–2017<br>2019<br>2026',
      },
      ['2017 disbandments', '2026 reformations'],
    )
    expect(readStatus(ioi, '2027-01-01')).toEqual({
      disbandedOn: '2026-12-30',
      onHiatus: false,
      reformed: false,
    })
    const dustin = lead('DUSTIN', {
      disbanded: 'May 24, 2021 {{small|(initial)}}<br>February 22, 2026',
      reformed: 'December 26, 2021',
      years: '2019–2026',
    })
    expect(readStatus(dustin, TODAY).disbandedOn).toBe('2026-02-22')
  })
  it('… ou parce qu’elles s’arrêtent : f(x), GFRIEND', () => {
    const paused = { disbandedOn: null, onHiatus: true, reformed: false }
    const fx = lead('f(x)', { years: '2009–2016<br>2019-2021' })
    expect(readStatus(fx, '2027-01-02')).toEqual(paused)
    const gfriend = lead('GFRIEND', { years: '2015–2021<br>2024–2025' })
    expect(readStatus(gfriend, '2027-01-02')).toEqual(paused)
    // Il reste une chance à celui de l'an dernier, et un champ vide ne dit rien.
    expect(readStatus(lead('IRION', { years: '2026' }), '2027-01-02').onHiatus).toBe(false)
    expect(readStatus(lead('X', {}), '2027-01-02').onHiatus).toBe(false)
  })
  it('une pause se lit dans les années d’activité : AB6IX', () => {
    const ab6ix = lead('AB6IX', { years: '2019–2026 {{small|(indefinite hiatus)}}' })
    expect(readStatus(ab6ix, TODAY)).toEqual({
      disbandedOn: null,
      onHiatus: true,
      reformed: false,
    })
  })
  it('CIX est noté des deux façons : la séparation, datée, l’emporte', () => {
    const cix = lead(
      'CIX',
      { disbanded: 'May 31, 2026', years: '2019–2026 {{small|(indefinite hiatus)}}' },
      ['2026 disbandments'],
    )
    expect(readStatus(cix, TODAY)).toMatchObject({ disbandedOn: '2026-05-31', onHiatus: false })
  })
})

const group = (name: string, debut_date: string | null, members: string[]): KnownGroup => ({
  id: name,
  name,
  debut_date,
  members: members.map((stage_name) => ({
    id: stage_name,
    stage_name,
    real_name: null,
    birthday: null,
    status: 'active',
    on_hiatus: false,
  })),
})

describe('isSameGroup', () => {
  it('deux VVS se sont séparés en 2026 : la date de débuts, ou les membres', () => {
    expect(isSameGroup(VVS_GIRLS, group('VVS', '2025-04-22', []))).toBe(true)
    expect(isSameGroup(VVS_GIRLS, group('VVS', null, ['Lena', 'Rana', 'Ilee']))).toBe(true)
    expect(isSameGroup(VVS_GIRLS, group('VVS', '2015-01-06', ['Hwang', 'Jin', 'Kei']))).toBe(false)
  })
})

/** Ajouté avant l'annonce de ses débuts : ni date ni membre à comparer. */
describe('un groupe dont on ne sait encore rien', () => {
  const nMoi = lead('N Moi', { name: 'n Moi', hangul: '앤무아', debut: 'January 14, 2027' })
  const known = (name_aliases: string[]) => ({ ...group('n Moi', null, []), name_aliases })

  it('se reconnaît à son nom coréen, jamais au seul nom', () => {
    expect(isSameGroup(nMoi, known(['앤무아']))).toBe(true)
    expect(isSameGroup(nMoi, known([]))).toBe(false)
    expect(isSameGroup(nMoi, known(['누구']))).toBe(false)
  })
})

describe('newName', () => {
  const ofcore = lead("OF'CORE", {
    name: "OF'CORE",
    formerly: 'NWH:I (뉴이) {{small|(2025–2026)}}',
  })
  it('NWH:I s’appelle maintenant OF’CORE', () => {
    expect(newName(ofcore, 'NWH:I')).toBe("OF'CORE")
    expect(newName(ofcore, "OF'CORE")).toBeNull()
  })
  it('un nom d’avant les débuts n’a jamais été le leur', () => {
    const triBe = lead('TRI.BE', {
      name: 'TRI.BE',
      formerly: 'LIONGIRLS {{small|(pre-debut)}}<br>TRI.ANGLE {{small|(pre-debut)}}',
    })
    expect(newName(triBe, 'LIONGIRLS')).toBeNull()
  })
})

describe('memberChanges', () => {
  const NONE: MemberChanges = { left: [], paused: [], resumed: [], joined: [], unknown: [] }

  it('ENHYPEN : la page s’appelle Evan, le lien dit encore Heeseung', () => {
    const page = lead('ENHYPEN', {
      current: '* [[Jay (ENHYPEN)|Jay]]\n* [[NI-KI]]',
      former: '* [[Evan (born 2001)|Heeseung]]',
    })
    expect(memberChanges(page, group('ENHYPEN', null, ['Jay', 'Ni-ki', 'Heeseung']))).toEqual({
      ...NONE,
      left: ['Heeseung'],
    })
  })
  it('KATSEYE : deux membres en pause que nous n’avions pas', () => {
    const page = lead('KATSEYE', {
      current: '* [[Lara (KATSEYE)|Lara]]\n* [[Megan]]',
      inactive: '* [[Manon]]\n* [[Sophia]]',
    })
    expect(memberChanges(page, group('KATSEYE', null, ['Lara', 'Megan']))).toEqual({
      ...NONE,
      joined: [
        { name: 'Manon', onHiatus: true, page: 'Manon' },
        { name: 'Sophia', onHiatus: true, page: 'Sophia' },
      ],
    })
  })
  it('pause, puis reprise', () => {
    const away = lead('BABYMONSTER', { current: '* [[Ruka]]', inactive: '* [[Rami]]' })
    const back = lead('BABYMONSTER', { current: '* [[Ruka]]\n* [[Rami]]' })
    const ours = group('BABYMONSTER', null, ['Ruka', 'Rami'])
    expect(memberChanges(away, ours)).toEqual({ ...NONE, paused: ['Rami'] })
    ours.members[1].on_hiatus = true
    expect(memberChanges(away, ours)).toEqual(NONE)
    expect(memberChanges(back, ours)).toEqual({ ...NONE, resumed: ['Rami'] })
  })
  it('Highlight : « Doojoon » et « Dujun » sont une seule personne', () => {
    const page = lead('Highlight', { current: '* [[Yoon Dujun]]\n* [[Yang Yoseop]]' })
    expect(memberChanges(page, group('Highlight', null, ['Doojoon', 'Yoseob']))).toEqual(NONE)
  })
  it.each([
    ['Ahn Yujin', 'An Yujin'],
    ['Gahyeon', 'Gahyun'],
  ])('« %s » et « %s » aussi', (ours, theirs) => {
    const page = lead('X', { current: `* [[${theirs}]]` })
    expect(memberChanges(page, group('X', null, [ours]))).toEqual(NONE)
  })
  it('« Choi Han Bin » n’est pas « Choi Han Seok »', () => {
    const page = lead('X', { current: '* [[Choi Han Bin]]' })
    expect(memberChanges(page, group('X', null, ['Choi Han Seok']))).toEqual({
      ...NONE,
      unknown: ['Choi Han Seok'],
    })
  })
  it('un nom à nous introuvable : personne n’est ajouté (Jooheon, devenu Joohoney)', () => {
    const page = lead('MONSTA X', { current: '* [[Shownu]]\n* [[Joohoney]]' })
    expect(memberChanges(page, group('MONSTA X', null, ['Shownu', 'Jooheon']))).toEqual({
      ...NONE,
      unknown: ['Jooheon'],
    })
  })
  it('aucun membre chez nous : le line-up entier, même d’un groupe séparé', () => {
    const { joined } = memberChanges(VVS_GIRLS, group('VVS', null, []))
    expect(joined.map(({ name }) => name)).toEqual(['Lena', 'Brittney', 'Rana', 'Ilee'])
  })
  it('un groupe séparé garde son line-up : tous y sont « former »', () => {
    expect(memberChanges(VVS_GIRLS, group('VVS', null, ['Lena', 'Rana']))).toEqual(NONE)
  })
})

describe('les dates de naissance', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  const WIKI: Record<string, string> = {
    KATSEYE:
      '{{Infobox_musical_artist\n| name = KATSEYE\n| debut = June 28, 2024\n| current = * [[Manon]]\n* [[Lara]]\n* [[Megan (KATSEYE)|Megan]]\n}}',
    Manon: '{{Infobox\n| birth_date = {{Birth date and age|2002|6|26}}\n}}',
    Lara: '{{Infobox\n| birth_date = {{Birth date and age|2005|11|3}}\n}}',
    'Megan (KATSEYE)': '{{Infobox\n| birth_date = {{Birth date and age|2006|2|10}}\n}}',
  }

  it('trouve celles qui manquent, signale celles qui diffèrent, sans y toucher', async () => {
    vi.stubGlobal('fetch', async (address: string) => {
      const titles = new URL(address).searchParams.get('titles')?.split('|') ?? []
      const pages = titles.map((title) =>
        WIKI[title]
          ? { title, revisions: [{ slots: { main: { content: WIKI[title] } } }] }
          : { title, missing: true },
      )
      return Response.json({ query: { pages } })
    })
    vi.useFakeTimers({ now: new Date('2027-01-04T03:00:00Z'), toFake: ['Date'] }) // un lundi
    const seat = (id: string, stage_name: string, birthday: string | null) => ({
      id,
      group_id: 'katseye',
      slug: `katseye-${stage_name.toLowerCase()}`,
      stage_name,
      birthday,
      real_name: null,
      status: 'active',
      on_hiatus: false,
      canonical_id: null,
    })
    const db = fakeDb({
      groups: [
        {
          id: 'katseye',
          slug: 'katseye',
          name: 'KATSEYE',
          is_solo: false,
          debut_date: '2024-06-28',
          disbanded_on: null,
          on_hiatus: false,
          name_aliases: [],
          wiki_page: 'KATSEYE',
          image_url: 'x',
        },
      ],
      members: [
        seat('00000000-m', 'Manon', null),
        seat('00000001-l', 'Lara', '2005-03-11'),
        // Son tour est un autre jour.
        seat('00000002-g', 'Megan', '2006-10-02'),
      ],
    })
    const { born, disputed } = await refreshGroupStatus(db)
    expect(born).toEqual(['Manon'])
    expect(disputed).toEqual([{ id: '00000001-l', name: 'Lara', wiki: '2005-11-03' }])
    const { data } = await db.from('members').select('birthday')
    expect(data?.map(({ birthday }) => birthday)).toEqual([
      '2002-06-26',
      '2005-03-11',
      '2006-10-02',
    ])
  })
})
