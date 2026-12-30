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
          query: { prefixsearch: [{ title: 'Jimin (15&)' }, { title: 'Jimin (BTS)' }] },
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
})
