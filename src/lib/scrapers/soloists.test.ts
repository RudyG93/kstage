import { describe, expect, it } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { addSoloists, isHisClip } from './soloists'

const group = (name: string, over = {}) => ({
  id: name,
  slug: name.toLowerCase(),
  name,
  name_aliases: [] as string[],
  is_solo: false,
  discreet: false,
  confidence: 'verified',
  wiki_page: name,
  part_of: null,
  ...over,
})
const member = (home: ReturnType<typeof group>, stage_name: string, over = {}) => ({
  id: `${home.name}-${stage_name}`,
  group_id: home.id,
  groups: home,
  slug: `${home.slug}-${stage_name.toLowerCase()}`,
  stage_name,
  real_name: null as string | null,
  birthday: null as string | null,
  canonical_id: null as string | null,
  links: null,
  status: 'active',
  photo_url: 'https://exemple/portrait.webp',
  photo_source_key: null,
  photo_credit: null,
  ...over,
})
const person = (title: string, birth: string, discography: string, korean = '') => ({
  title,
  categories: [] as string[],
  wikitext: `{{Infobox person
| name       = ${title.replace(/ \(.*/, '')}
| birth_date = {{Birth date and age|${birth}}}
}}
'''${title.replace(/ \(.*/, '')}''' (Korean: ${korean}) is a singer.

==Discography==
${discography}`,
})
const DISC = '====Mini albums====\n* [[Na]] (2026)'

const setUp = () => {
  const twice = group('TWICE')
  const boynextdoor = group('BOYNEXTDOOR')
  const nct = group('NCT 127')
  const bts = group('BTS')
  const jimin = group('Jimin', { is_solo: true, wiki_page: null })
  const release = (id: string, home: ReturnType<typeof group>, title: string, over = {}) => ({
    id,
    group_id: home.id,
    groups: home,
    title,
    type: 'release',
    hidden: false,
    stage_title: null,
    ...over,
  })
  const tables = {
    groups: [twice, boynextdoor, nct, bts, jimin] as Record<string, unknown>[],
    members: [
      member(twice, 'Nayeon', { birthday: '1995-09-22', real_name: 'Im Nayeon' }),
      member(twice, 'Momo'),
      member(nct, 'Jaehyun'),
      member(boynextdoor, 'Jaehyun', { birthday: '2003-12-04' }),
      member(bts, 'Jimin', { canonical_id: 'Jimin-Jimin' }),
      member(jimin, 'Jimin'),
    ] as Record<string, unknown>[],
    events: [
      release('nasty', twice, 'NAYEON (TWICE) Single Album – NA-sty (2026)'),
      release('lucky', twice, 'TWICE 9th Mini Album – LUCKY (2026)'),
      release('stage', twice, 'Music Core', {
        type: 'music_show',
        stage_title: 'NAYEON (나연(TWICE)) - BABY ANGEL | Show! MusicCore',
      }),
      release('dehors', bts, 'Inkigayo', {
        type: 'music_show',
        start_at: '2026-08-23T06:25:00+00:00',
        stage_title: '지민 (방탄소년단) - Who | SBS 260823 방송',
      }),
      release('double', bts, 'Music Core', {
        type: 'music_show',
        start_at: '2026-08-22T06:15:00+00:00',
        stage_title: '지민 (방탄소년단) - Who | Show! MusicCore',
      }),
      release('deja', jimin, 'Music Core', {
        type: 'music_show',
        start_at: '2026-08-22T06:15:00Z',
        stage_title: 'Jimin - Who | Show! MusicCore',
      }),
      release('ours', twice, 'Music Core', {
        type: 'music_show',
        stage_title: 'TWICE (트와이스) - LUCKY | Show! MusicCore',
      }),
    ] as Record<string, unknown>[],
  }
  const lineup = (title: string, links: string) => ({
    title,
    categories: [] as string[],
    wikitext: `{{Infobox\n| current = ${links}\n}}`,
  })
  const pages = [
    lineup('TWICE', '[[Nayeon (TWICE)|Nayeon]]<br>[[Momo]]'),
    lineup('NCT 127', '[[Jaehyun (NCT)|Jaehyun]]'),
    lineup('BOYNEXTDOOR', '[[Jaehyun (BOYNEXTDOOR)|Jaehyun]]'),
    lineup('BTS', '[[Jimin (BTS)|Jimin]]'),
    person('Nayeon (TWICE)', '1995|9|22', DISC),
    person('Momo', '1996|11|9', '====Features====\n* [[X]] (2026)'),
    person('Jaehyun (NCT)', '1997|2|14', DISC),
    person('Jaehyun (BOYNEXTDOOR)', '2003|12|4', ''),
    person('Jimin (BTS)', '1995|10|13', DISC, '지민'),
  ]
  const run = () =>
    addSoloists(
      fakeDb(tables),
      new Date('2026-12-30'),
      async (titles) =>
        new Map(pages.filter((p) => titles.includes(p.title)).map((p) => [p.title, p])),
    )
  return { tables, run, pages, lineup }
}

describe('addSoloists', () => {
  it('donne sa page à qui a un disque, et à personne d’autre', async () => {
    const { tables, run } = setUp()
    const { created, errors } = await run()
    expect(created).toEqual(['Nayeon (TWICE)', 'Jaehyun (NCT 127)'])
    expect(errors).toEqual([])
    // Il y a deux Jaehyun : le sien dit d'où il vient.
    const added = tables.groups.slice(5)
    expect(added.map(({ slug }) => slug)).toEqual(['nayeon', 'jaehyun-nct-127'])
    expect(added[0]).toMatchObject({ name: 'Nayeon', is_solo: true, wiki_page: 'Nayeon (TWICE)' })
  })

  it('jamais pour qui a été écarté, même avec cinq disques', async () => {
    const { tables, run, pages, lineup } = setUp()
    const bigbang = group('BIGBANG')
    tables.groups.push(bigbang)
    tables.members.push(member(bigbang, 'Seungri', { status: 'former' }))
    pages.push(lineup('BIGBANG', '[[Seungri]]'), person('Seungri', '1990|12|12', DISC))
    expect((await run()).created).not.toContain('Seungri (BIGBANG)')
  })

  it('attend un portrait, et n’annonce pas l’anniversaire de qui n’est plus là', async () => {
    const { tables, run, pages, lineup } = setUp()
    const shinee = group('SHINee')
    const toz = group('TOZ')
    tables.groups.push(shinee, toz)
    tables.members.push(
      member(shinee, 'Jonghyun', { status: 'deceased', birthday: '1990-04-08' }),
      member(toz, 'Anthonny', { photo_url: null }),
    )
    pages.push(
      lineup('SHINee', '[[Jonghyun (SHINee)|Jonghyun]]'),
      lineup('TOZ', '[[Anthonny]]'),
      person('Jonghyun (SHINee)', '1990|4|8', DISC),
      person('Anthonny', '2004|2|13', DISC),
    )
    const { created } = await run()
    expect(created).toContain('Jonghyun (SHINee)')
    expect(created).not.toContain('Anthonny (TOZ)')
    expect(tables.members.find(({ slug }) => slug === 'jonghyun')!.status).toBe('deceased')
  })

  it('prend sur sa page la date de naissance que son groupe n’a pas', async () => {
    const { tables, run } = setUp()
    await run()
    expect(tables.members.find((m) => m.slug === 'jaehyun-nct-127')!.birthday).toBe('1997-02-14')
  })

  it('recopie ce qu’on sait d’elle, et relie sa fiche chez TWICE à sa page', async () => {
    const { tables, run } = setUp()
    await run()
    const own = tables.members.find((m) => m.slug === 'nayeon')!
    expect(own).toMatchObject({
      position: 'Soloist',
      birthday: '1995-09-22',
      real_name: 'Im Nayeon',
      photo_url: 'https://exemple/portrait.webp',
    })
    expect(own.canonical_id ?? null).toBeNull()
    expect(tables.members[0].canonical_id).toBe(own.id)
  })

  it('ses sorties et ses passages la suivent, ceux de TWICE restent', async () => {
    const { tables, run } = setUp()
    const { moved } = await run()
    const page = tables.groups.find(({ slug }) => slug === 'nayeon')!.id
    expect(tables.events.filter((e) => e.group_id === page).map(({ id }) => id)).toEqual([
      'nasty',
      'stage',
    ])
    expect(moved).toBe(4)
  })

  it('qui avait déjà sa page récupère, sans doublon, ce qui le nomme en coréen', async () => {
    const { tables, run } = setUp()
    const { errors } = await run()
    expect(errors).toEqual([])
    const place = (id: string) => {
      const event = tables.events.find((e) => e.id === id)!
      return [event.group_id, event.hidden]
    }
    expect(place('dehors')).toEqual(['Jimin', false])
    expect(place('double')).toEqual(['BTS', true])
    expect(tables.groups.find(({ id }) => id === 'Jimin')!.name_aliases).toEqual(['지민'])
  })

  it('relie à sa page chaque fiche de la même personne', async () => {
    const { tables, run, pages, lineup } = setUp()
    const unit = group('NCT DREAM')
    tables.groups.push(unit)
    tables.members.push(member(unit, 'Jimin'))
    pages.push(lineup('NCT DREAM', '[[Jimin (BTS)|Jimin]]'))
    await run()
    const seat = tables.members.find(({ group_id }) => group_id === 'NCT DREAM')!
    expect(seat.canonical_id).toBe('Jimin-Jimin')
  })

  // Deux artistes du même nom : aucun robot n'aurait su à qui donner « MARK (마크) », et Mark de NCT
  // aurait perdu ses passages (2027-01-02).
  it('le nom de quelqu’un d’autre reste à lui', async () => {
    const { tables, run, pages, lineup } = setUp()
    const mark = group('Mark', { is_solo: true, wiki_page: 'Mark Lee', name_aliases: ['마크'] })
    const got7 = group('GOT7')
    tables.groups.push(mark, got7)
    tables.members.push(member(mark, 'Mark', { birthday: '1999-08-02' }), member(got7, 'Mark'))
    pages.push(
      lineup('GOT7', '[[Mark (GOT7)|Mark]]'),
      person('Mark (GOT7)', '1993|9|4', DISC, '마크'),
    )
    const check = () =>
      expect(tables.groups.find(({ slug }) => slug === 'mark-got7')).toMatchObject({
        name: 'Mark (GOT7)',
        name_aliases: [],
      })
    await run()
    check()
    // Le lendemain, sa page se complète : toujours sans ce nom-là.
    for (const m of tables.members) m.groups ??= tables.groups.find(({ id }) => id === m.group_id)
    await run()
    check()
  })

  it('un second passage n’ajoute rien', async () => {
    const { tables, run } = setUp()
    await run()
    for (const m of tables.members) m.groups ??= tables.groups.find(({ id }) => id === m.group_id)
    expect((await run()).created).toEqual([])
  })
})

describe('isHisClip : les vrais titres du 2026-12-30', () => {
  it.each([
    ['Nayeon', 'TWICE', 'NAYEON “POP!” M/V'],
    ['Hyojung', 'Oh My Girl', "HYOJUNG (OH MY GIRL) '미완성일지도' MV"],
    ['Bang Ye Dam', 'Treasure', "BANG YE DAM of TREASURE - '왜요 (WAYO)' M/V"],
    ['Kim Lip', 'ARTMS', 'Kim Lip ‘Can You Entertain?’ Official MV | ARTMS'],
    ['V', 'BTS', "V 'Slow Dancing' Official MV"],
    ['K', '&TEAM', "K (&TEAM) 'Solo' MV"],
    ['Chaeryeong', 'ITZY', 'ITZY CHAERYEONG "Mine" M/V @ITZY'],
    ['한동', 'Dreamcatcher', "[Special Clip] Dreamcatcher(드림캐쳐) 한동 '한겨울 (寒冬)'"],
  ])('%s, de %s : « %s »', (name, home, title) => {
    expect(isHisClip(title, [name], [home])).toBe(true)
  })
  it.each([
    ['Hanni', 'NewJeans', "NewJeans (뉴진스) 'OMG' Performance Video (HANNI ver.)"],
    ['Winter', 'aespa', "aespa 에스파 'Winter Song' MV"],
    ['Hoshi', 'Seventeen', "HOSHI X WOOZI '동갑내기' Official MV"],
    ['V', 'BTS', 'BTS (방탄소년단) ‘Butter’ Official M/V'],
    ['조슈아', 'Seventeen', "12 o'clock - 정한×조슈아 (SEVENTEEN) | SBS 261025 방송"],
    ['The8', 'Seventeen', "[Special Video] SVT JUN&THE8 'MY I' CHN ver."],
    ['이승협', 'N.Flying', 'N.Flying (엔플라잉) – 봄이 부시게 이승협 Focused (M/V ver.)'],
    ['Riaan', 'hrtz.wav', "[FAN PICK CAM 4K] hrtz.wav - RIAAN 'ALIVE’ [THE SHOW] 260915 방송"],
  ])('%s, de %s, n’a pas « %s »', (name, home, title) => {
    expect(isHisClip(title, [name], [home])).toBe(false)
  })
})
