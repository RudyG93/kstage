import { describe, it, expect } from 'vitest'
import { __testables } from './mv-recovery'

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
