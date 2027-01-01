import { afterEach, describe, it, expect, vi } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { __testables, recoverMvsFromFandom } from './mv-recovery'

const { cleanAlias, isUsableAlias } = __testables
const accepts = (raw: string) => {
  const a = cleanAlias(raw)
  return isUsableAlias(a) ? a : null
}

// L'infobox fandom est éditée par n'importe qui, et ses alias servent de
// PRÉDICAT au matching des MV et des stages. Deux fragments de wikitext ont
// franchi la première version de ce garde et sont restés en base.
describe('alias fandom', () => {
  it('accepte un nom hangul', () => {
    expect(accepts('에이엔')).toBe('에이엔')
  })

  it('accepte un nom latin composé', () => {
    expect(accepts('  Miwan   Sonyeon ')).toBe('Miwan Sonyeon')
  })

  it('nettoie une fermeture de template collée au nom (cas AEN en base)', () => {
    expect(accepts('에이엔 )}}')).toBe('에이엔')
  })

  it('refuse un fragment de syntaxe pur (cas V8 en base)', () => {
    expect(accepts('| katakana =')).toBeNull()
  })

  it('refuse un débris AU MILIEU du nom — impossible à nettoyer par les bords', () => {
    expect(accepts('ABC | katakana = DEF')).toBeNull()
  })

  it('refuse un mot générique d’infobox', () => {
    expect(accepts('Korean')).toBeNull()
    expect(accepts('stage name')).toBeNull()
  })

  it('refuse ce qui ne porte ni lettre ni chiffre', () => {
    expect(accepts('—')).toBeNull()
    expect(accepts('()')).toBeNull()
  })

  it('refuse trop court ou trop long', () => {
    expect(accepts('A')).toBeNull()
    expect(accepts('x'.repeat(61))).toBeNull()
  })
})

// Jimin n'avait aucun clip sur le site : le robot lisait la page « Jimin », qui ne
// fait qu'orienter vers ses homonymes, et concluait qu'il n'y avait rien.
describe('la page d’un soliste', () => {
  afterEach(() => vi.unstubAllGlobals())

  const WIKI: Record<string, string> = {
    Jimin: '{{Disambig|artist}}\n* [[Jimin (15&)]]\n* [[Jimin (BTS)]]',
    'Jimin (15&)': "==Discography==\n* [[Hopin']]",
    'Jimin (BTS)': '==Discography==\n* [[Face (Jimin)]]',
    'Face (Jimin)': '[https://www.youtube.com/watch?v=nM0xDI5R50E Like Crazy]',
  }
  const asked: string[] = []
  const stubWiki = () => {
    asked.length = 0
    vi.stubGlobal('fetch', async (address: string) => {
      const query = new URL(address).searchParams
      const titles = query.get('titles')?.split('|') ?? []
      asked.push(...titles)
      if (titles.length > 0)
        return Response.json({
          query: {
            pages: titles.map((title) =>
              WIKI[title]
                ? { title, revisions: [{ slots: { main: { content: WIKI[title] } } }] }
                : { title, missing: true },
            ),
          },
        })
      if (query.get('list') === 'prefixsearch')
        return Response.json({
          query: {
            prefixsearch: ['Jimin (15&)', 'Jimin (BTS)', 'Jimin (singer)'].map((title) => ({
              title,
            })),
          },
        })
      return Response.json({})
    })
  }
  const db = (group: Record<string, unknown>) =>
    fakeDb({
      groups: [
        { id: 'solo', slug: 'jimin', name: 'Jimin', wiki_page: null, is_solo: true, ...group },
      ],
      members: [
        { id: 'jimin-solo', group_id: 'solo', canonical_id: null },
        { id: 'jimin-bts', group_id: 'bts', canonical_id: 'jimin-solo', groups: { name: 'BTS' } },
      ],
    })

  it('est celle de son groupe, jamais celle d’un homonyme', async () => {
    stubWiki()
    const result = await recoverMvsFromFandom(db({}), 'solo', 'clé')
    expect(result).toMatchObject({
      page: 'Jimin (BTS)',
      reason: 'vidéos indisponibles',
      scanned: 1,
    })
    expect(asked).not.toContain('Jimin (15&)')
  })

  it('sans groupe connu, une page d’homonymes ne vaut rien, sauf adresse donnée', async () => {
    stubWiki()
    const alone = await recoverMvsFromFandom(db({ id: 'x' }), 'x', 'clé')
    expect(alone.reason).toBe('page fandom introuvable')
    const told = await recoverMvsFromFandom(db({ id: 'x', wiki_page: 'Jimin (BTS)' }), 'x', 'clé')
    expect(told.page).toBe('Jimin (BTS)')
  })

  // « Taeyeon » mène à neuf personnes, et son groupe n'est pas chez nous : jamais lue (2027-01-01).
  it('à défaut de groupe, c’est celle du même compte ou de la même naissance', async () => {
    WIKI['Jimin (singer)'] =
      '{{Infobox\n| birth_date = {{Birth date and age|1991|1|8}}\n| sns = {{Instagram|jiminbaby_18}}\n}}\n==Discography==\n* [[Hey]]'
    stubWiki()
    const solo = (birthday: string | null, instagram?: string) =>
      fakeDb({
        groups: [
          {
            id: 'x',
            slug: 'x',
            name: 'Jimin',
            wiki_page: null,
            is_solo: true,
            links: { instagram },
          },
        ],
        members: [{ id: 'x-solo', group_id: 'x', birthday, real_name: 'Shin Jimin' }],
      })
    const born = solo('1991-01-08')
    expect((await recoverMvsFromFandom(born, 'x', 'clé')).page).toBe('Jimin (singer)')
    // Son adresse est gardée : les robots des disques et des sorties s'en servent.
    const { data } = await born.from('groups').select('wiki_page')
    expect(data?.[0].wiki_page).toBe('Jimin (singer)')

    const known = solo(null, 'https://www.instagram.com/Jiminbaby_18/')
    expect((await recoverMvsFromFandom(known, 'x', 'clé')).page).toBe('Jimin (singer)')
    expect((await recoverMvsFromFandom(solo('1995-10-13'), 'x', 'clé')).page).toBeNull()
  })

  // « 박재범, 기린 - 'CITY BREEZE' » n'était à personne, et KOPIS dit « 이지은 » pour IU.
  it('donne son nom coréen et son nom de naissance, s’ils manquent', async () => {
    WIKI.IU =
      "{{Infobox person\n| birth_name = Lee Ji-eun (이지은)\n}}\n'''IU''' (아이유) is a singer."
    WIKI.BIBI =
      "{{Infobox person\n| birth_name = Kim Hyeong-seo\n}}\n'''BIBI''' (비비) is a singer."
    stubWiki()
    const solo = (id: string) => ({ slug: id, name: id, wiki_page: null, is_solo: true, id })
    const base = fakeDb({
      groups: [
        { ...solo('IU'), name_aliases: [] },
        { ...solo('BIBI'), name_aliases: ['nakedbibi'] },
        { ...solo('ViVi'), name_aliases: ['비비'] },
      ],
      members: [
        { id: 'iu', group_id: 'IU', real_name: null, canonical_id: null },
        { id: 'bibi', group_id: 'BIBI', real_name: 'Kim Hyungseo', canonical_id: null },
      ],
    })
    await recoverMvsFromFandom(base, 'IU', 'clé')
    await recoverMvsFromFandom(base, 'BIBI', 'clé')
    const { data: groups } = await base.from('groups').select('id, name_aliases')
    expect(groups?.map((group) => group.name_aliases)).toEqual([
      ['아이유'],
      ['nakedbibi'],
      ['비비'],
    ])
    const { data: members } = await base.from('members').select('real_name')
    expect(members?.map((member) => member.real_name)).toEqual(['Lee Ji-eun', 'Kim Hyungseo'])
  })
})
