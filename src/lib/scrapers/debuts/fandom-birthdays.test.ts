import { afterEach, describe, it, expect, vi } from 'vitest'
import {
  fetchMemberBirthday,
  parseBirthdayFromWikitext,
  titleNamesMember,
  sameGroup,
  mentionsGroup,
} from './fandom-birthdays'

// La date de naissance produit les events anniversaire : une date fausse est
// pire qu'une date absente, elle crée un event qui n'existe pas.
describe('parseBirthdayFromWikitext', () => {
  it('lit le template canonique', () => {
    expect(parseBirthdayFromWikitext('{{Birth date and age|1998|3|24}}')).toBe('1998-03-24')
  })

  it('lit le template avec un drapeau de format', () => {
    expect(parseBirthdayFromWikitext('{{Birth date and age|df=yes|2006|11|2}}')).toBe('2006-11-02')
  })

  it('lit la forme littérale', () => {
    expect(parseBirthdayFromWikitext('| birth_date = March 24, 1998')).toBe('1998-03-24')
  })

  it('refuse une date impossible plutôt que de la décaler', () => {
    // Un Date brut transformerait le 31 février en 3 mars, silencieusement.
    expect(parseBirthdayFromWikitext('{{Birth date and age|2000|2|31}}')).toBeNull()
    expect(parseBirthdayFromWikitext('{{Birth date and age|2000|13|1}}')).toBeNull()
  })

  it('refuse une année hors bornes plausibles', () => {
    expect(parseBirthdayFromWikitext('{{Birth date and age|1810|1|1}}')).toBeNull()
    expect(parseBirthdayFromWikitext('{{Birth date and age|2999|1|1}}')).toBeNull()
  })

  it('rend null quand la fiche ne porte pas de date', () => {
    expect(parseBirthdayFromWikitext('| name = TUIDE\n| debut = August 24, 2026')).toBeNull()
  })
})

describe('titleNamesMember', () => {
  it('accepte le titre nu et le titre désambiguïsé', () => {
    expect(titleNamesMember('Jia', 'Jia')).toBe(true)
    expect(titleNamesMember('Jia (TUIDE)', 'Jia')).toBe(true)
  })

  it('refuse la page du GROUPE arrivée en tête de recherche', () => {
    expect(titleNamesMember('TUIDE', 'Jia')).toBe(false)
  })

  it('refuse une autre personne — les noms de scène sont massivement homonymes', () => {
    expect(titleNamesMember('Jiah (Kep1er)', 'Jia')).toBe(false)
  })
})

describe('garde anti-homonyme', () => {
  it('accepte une désambiguïsation qui nomme le bon groupe', () => {
    expect(sameGroup('ITZY', 'ITZY')).toBe(true)
    expect(sameGroup('Itzy', 'ITZY')).toBe(true)
  })

  it("refuse la page d'une homonyme d'un AUTRE groupe", () => {
    // « Yuna » existe chez ITZY, chez Brave Girls, et ailleurs : sans ce garde
    // on écrivait une date plausible mais fausse, donc un anniversaire fantôme.
    expect(sameGroup('Brave Girls', 'ITZY')).toBe(false)
  })

  it('accepte une page nue dont l’infobox cite le groupe', () => {
    expect(mentionsGroup('| name = Jia\n| group = TUIDE\n', 'TUIDE')).toBe(true)
  })

  it('refuse une page nue qui ne cite pas le groupe', () => {
    expect(mentionsGroup('| name = Jia\n| group = Kep1er\n', 'TUIDE')).toBe(false)
  })

  it('ne regarde que la tête de page : une mention lointaine ne prouve rien', () => {
    const loin = '| name = Jia\n' + 'x'.repeat(4000) + 'TUIDE'
    expect(mentionsGroup(loin, 'TUIDE')).toBe(false)
  })
})

// La réponse telle que l'API de Fandom l'envoie : un champ mal lu ne lève aucune
// erreur, les dates cessent juste d'arriver.
describe('fetchMemberBirthday', () => {
  afterEach(() => vi.unstubAllGlobals())

  const answer = (title: string, wikitext: string) =>
    vi.stubGlobal('fetch', (url: string) =>
      Promise.resolve(
        Response.json(
          url.includes('action=query')
            ? { query: { search: [{ pageid: 7, title }] } }
            : { parse: { pageid: 7, wikitext: { '*': wikitext } } },
        ),
      ),
    )

  it('lit la date sur la page du membre', async () => {
    answer('Jia (TUIDE)', '{{Birth date and age|2006|11|2}}')
    expect(await fetchMemberBirthday('Jia', 'TUIDE')).toBe('2006-11-02')
  })

  it('laisse la page d’un homonyme', async () => {
    answer('Jia (Miss A)', '{{Birth date and age|1989|2|3}}')
    expect(await fetchMemberBirthday('Jia', 'TUIDE')).toBeNull()
  })
})
