import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isPlaceholderRelease } from './comeback-ingest'
import { monthlyPostSlugs, parseDbkpopTable } from './dbkpop'

const here = dirname(fileURLToPath(import.meta.url))
const fixture = readFileSync(join(here, '__fixtures__/dbkpop-2027-01.html'), 'utf8')
const PAGE = 'https://dbkpop.com/2026/12/04/january-2027-k-pop-comebacks-and-debuts/'

describe('monthlyPostSlugs', () => {
  it('passe l’année à partir de décembre', () => {
    expect(monthlyPostSlugs(new Date('2026-12-23T03:00:00Z'))).toEqual([
      'december-2026-k-pop-comebacks-and-debuts',
      'january-2027-k-pop-comebacks-and-debuts',
      'february-2027-k-pop-comebacks-and-debuts',
    ])
  })
  it('raisonne en heure de Séoul (31 décembre 16:00 UTC = 1er janvier KST)', () => {
    expect(monthlyPostSlugs(new Date('2026-12-31T16:00:00Z'))[0]).toBe(
      'january-2027-k-pop-comebacks-and-debuts',
    )
  })
})

describe('parseDbkpopTable (extrait réel, janvier 2027)', () => {
  const rows = parseDbkpopTable(fixture, PAGE)
  const by = (artist: string) => rows.find((r) => r.artist === artist)!

  it('lit chaque ligne datée, à minuit KST', () => {
    expect(rows).toHaveLength(8)
    expect(by('IU')).toMatchObject({
      title: 'Unknown Person',
      startAt: '2027-01-03T15:00:00.000Z',
      status: 'tentative',
    })
  })

  it('un titre manquant devient un provisoire que les autres sources pourront remplacer', () => {
    expect(by('ONF').title).toBe('ONF 10th Mini Album')
    expect(isPlaceholderRelease(by('ONF').title, 'ONF')).toBe(true)
    expect(isPlaceholderRelease(by('ZEROBASEONE').title, 'ZEROBASEONE')).toBe(true)
    expect(isPlaceholderRelease(by('IU').title, 'IU')).toBe(false)
  })

  it('la clé ne dépend pas du titre, et reste unique', () => {
    expect(by('ONF').sourceUrl).toBe(`${PAGE}#2027-01-11_onf`)
    expect(new Set(rows.map((r) => r.sourceUrl)).size).toBe(rows.length)
  })

  it('ignore un tableau sans les bonnes colonnes et les lignes sans date', () => {
    expect(parseDbkpopTable('<table><thead><tr><th>Foo</th></tr></thead></table>', PAGE)).toEqual(
      [],
    )
    const noDate = fixture.replace('2027-01-13', 'January TBA')
    expect(parseDbkpopTable(noDate, PAGE)).toHaveLength(7)
  })
})
