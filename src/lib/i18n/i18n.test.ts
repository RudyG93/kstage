import { describe, expect, it } from 'vitest'
import { matchLocale } from './config'
import { countryName } from './country'
import { translatorFor } from './dictionaries'
import { ordinal } from './ordinal'

const en = translatorFor('en')
const fr = translatorFor('fr')
const ja = translatorFor('ja')

describe('matchLocale', () => {
  it.each([
    ['fr-FR,fr;q=0.9,en;q=0.8', 'fr'],
    ['fr-CA', 'fr'],
    ['en-US,en;q=0.9,fr;q=0.8', 'en'],
    // Une langue que le site ne parle pas : la suivante dans l'ordre du visiteur.
    ['de,fr;q=0.8,en;q=0.5', 'fr'],
    ['ja;q=0.5,en;q=0.2,fr;q=0.9', 'fr'],
    ['ja,en-US;q=0.9', 'ja'],
    ['fr;q=0,en', 'en'],
    ['de', 'en'],
    ['ko-KR,ko;q=0.9,en-US;q=0.8', 'ko'],
    ['es-MX,es;q=0.9,en;q=0.8', 'es'],
    ['pt-BR,pt;q=0.9', 'pt'],
    ['id-ID,id;q=0.9,en;q=0.8', 'id'],
    ['*', 'en'],
    ['', 'en'],
    [null, 'en'],
  ])('%s → %s', (header, locale) => {
    expect(matchLocale(header)).toBe(locale)
  })
})

describe('t', () => {
  // « Les clips de ALLDAY PROJECT », « Les membres de IVE » : personne ne parle comme ça.
  it('élide « de » devant une voyelle, comme on le dit', () => {
    const fr = translatorFor('fr')
    const clips = (name: string) => fr('{name} music videos', { name })
    expect(['IVE', 'ALLDAY PROJECT', 'Yves', 'Onew', 'i-dle'].map(clips)).toEqual([
      'Les clips d’IVE',
      'Les clips d’ALLDAY PROJECT',
      'Les clips d’Yves',
      'Les clips d’Onew',
      'Les clips d’i-dle',
    ])
    for (const name of ['BTS', 'Yeonjun', 'ONEUS', 'ONE PACT', 'Hwasa', '82MAJOR', '(G)I-DLE'])
      expect(clips(name)).toBe(`Les clips de ${name}`)
    // Les autres langues n'élident pas, et un mot qui finit par « de » reste entier.
    expect(translatorFor('es')('{name} music videos', { name: 'IVE' })).toContain('IVE')
  })

  it('remplit les trous', () => {
    expect(en('More from {name}', { name: 'IU' })).toBe('More from IU')
    expect(fr('More from {name}', { name: 'IU' })).toBe('Plus d’IU')
  })

  it('accorde le nombre selon la langue : zéro est singulier en français', () => {
    const events = (t: typeof en, n: number) => t.count(n, '{n} event', '{n} events')
    expect([0, 1, 2].map((n) => events(en, n))).toEqual(['0 events', '1 event', '2 events'])
    expect([0, 1, 2].map((n) => events(fr, n))).toEqual([
      '0 événement',
      '1 événement',
      '2 événements',
    ])
  })

  it('le japonais n’accorde rien et ne met pas d’espaces', () => {
    expect([1, 2].map((n) => ja.count(n, '{n} event', '{n} events'))).toEqual([
      '1件の予定',
      '2件の予定',
    ])
    expect(ja('No results for “{query}”', { query: 'IU' })).toBe('「IU」の検索結果はありません')
  })

  it('zéro : pluriel en espagnol, singulier au Brésil', () => {
    const events = (locale: string, n: number) =>
      translatorFor(locale).count(n, '{n} event', '{n} events')
    expect([0, 1, 2].map((n) => events('es', n))).toEqual(['0 eventos', '1 evento', '2 eventos'])
    expect([0, 1, 2].map((n) => events('pt', n))).toEqual(['0 evento', '1 evento', '2 eventos'])
  })

  it('ne laisse pas une ponctuation française passer seule à la ligne', () => {
    expect(fr('Forgot password?')).toBe('Mot de passe oublié\u00a0?')
    expect(fr('No results for “{query}”', { query: 'a' })).toBe(
      'Aucun résultat pour «\u00a0a\u00a0»',
    )
  })

  it('langue inconnue ou absente : anglais', () => {
    expect(translatorFor(null).locale).toBe('en')
    expect(translatorFor('de').locale).toBe('en')
  })
})

describe('ordinal', () => {
  it.each([
    [1, '1st', '1re', '1回目'],
    [2, '2nd', '2e', '2回目'],
    [11, '11th', '11e', '11回目'],
    [23, '23rd', '23e', '23回目'],
  ])('%i', (n, english, french, japanese) => {
    expect(ordinal(n, 'en')).toBe(english)
    expect(ordinal(n, 'fr')).toBe(french)
    expect(ordinal(n, 'ja')).toBe(japanese)
  })

  it.each([
    ['es', '3.ª victoria'],
    ['pt', '3ª vitória'],
    ['id', 'Kemenangan ke-3'],
    ['ko', '3번째 1위'],
  ] as const)('%s : dans sa phrase', (locale, sentence) => {
    expect(translatorFor(locale)('{nth} win', { nth: ordinal(3, locale) })).toBe(sentence)
  })
})

describe('countryName', () => {
  it.each([
    ['Japan', 'Japon', '日本'],
    ['United States', 'États-Unis', 'アメリカ'],
    ['Hong Kong', 'Hong Kong', '香港'],
    ['Atlantis', 'Atlantis', 'Atlantis'],
  ])('%s → %s', (name, french, japanese) => {
    expect(countryName(name, 'ja')).toBe(japanese)
    expect(countryName(name, 'fr')).toBe(french)
    expect(countryName(name, 'en')).toBe(name)
  })

  it.each([
    ['es', 'Macao', 'Corea del Sur'],
    ['pt', 'Macau', 'Coreia do Sul'],
    ['id', 'Makau', 'Korea Selatan'],
    ['ko', '마카오', '한국'],
  ] as const)('%s : le nom de tous les jours', (locale, macau, korea) => {
    expect(countryName('Macau', locale)).toBe(macau)
    expect(countryName('South Korea', locale)).toBe(korea)
  })
})
