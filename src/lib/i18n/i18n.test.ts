import { describe, expect, it } from 'vitest'
import { matchLocale } from './config'
import { countryName } from './country'
import { translatorFor } from './dictionaries'
import { ordinal } from './ordinal'

const en = translatorFor('en')
const fr = translatorFor('fr')

describe('matchLocale', () => {
  it.each([
    ['fr-FR,fr;q=0.9,en;q=0.8', 'fr'],
    ['fr-CA', 'fr'],
    ['en-US,en;q=0.9,fr;q=0.8', 'en'],
    // Une langue que le site ne parle pas : la suivante dans l'ordre du visiteur.
    ['ja,fr;q=0.8,en;q=0.5', 'fr'],
    ['ja;q=0.5,en;q=0.2,fr;q=0.9', 'fr'],
    ['fr;q=0,en', 'en'],
    ['ja', 'en'],
    ['*', 'en'],
    ['', 'en'],
    [null, 'en'],
  ])('%s → %s', (header, locale) => {
    expect(matchLocale(header)).toBe(locale)
  })
})

describe('t', () => {
  it('remplit les trous', () => {
    expect(en('More from {name}', { name: 'IU' })).toBe('More from IU')
    expect(fr('More from {name}', { name: 'IU' })).toBe('Plus de IU')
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
    [1, '1st', '1re'],
    [2, '2nd', '2e'],
    [11, '11th', '11e'],
    [23, '23rd', '23e'],
  ])('%i', (n, english, french) => {
    expect(ordinal(n, 'en')).toBe(english)
    expect(ordinal(n, 'fr')).toBe(french)
  })
})

describe('countryName', () => {
  it.each([
    ['Japan', 'Japon'],
    ['United States', 'États-Unis'],
    ['Hong Kong', 'Hong Kong'],
    ['Atlantis', 'Atlantis'],
  ])('%s → %s', (name, french) => {
    expect(countryName(name, 'fr')).toBe(french)
    expect(countryName(name, 'en')).toBe(name)
  })
})
