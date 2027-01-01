import { describe, expect, it } from 'vitest'
import { detectInfoboxKind, field } from './fandom'

describe('detectInfoboxKind', () => {
  it('{{Infobox person}} = artiste (Yves, pages membres)', () => {
    expect(detectInfoboxKind('{{Infobox person\n| name = Yves')).toBe('artist')
  })
  it('{{Infobox musical artist}} = groupe (aespa, TOZ — malgré le nom)', () => {
    expect(detectInfoboxKind('{{Infobox musical artist\n| name = aespa')).toBe('group')
  })
  it('le même modèle avec des tirets bas (ILLIT, BABYMONSTER)', () => {
    expect(detectInfoboxKind('{{Infobox_musical_artist\n| name = ILLIT')).toBe('group')
    expect(detectInfoboxKind('{{Infobox_person\n| name = Hebi')).toBe('artist')
  })
  it('page sans infobox connue = unknown', () => {
    expect(detectInfoboxKind('{{Quote|...}}\ntexte')).toBe('unknown')
  })
})

// Fixtures = champs label/agency RÉELS des infobox fandom (incident agences
// concaténées 2026-08-20 : Yves « Paix Per Mil GOLDEN MOON BlockBerryCreative
// Hunus Entertainment » en prod).
describe('field — un champ vide ne déborde pas sur le suivant', () => {
  // Wikitext RECOPIÉ de la page QQQ (2026-08-23) : `| label` est vide et le
  // champ suivant partait dans l'agence. Le défaut valait pour tout champ vide.
  const QQQ = `{{Group infobox
| name        = QQQ
| years       = 2025–present
| label       = 
| current     = 
* [[KB]]
* [[Jisung (QQQ)|Jisung]]
| fandom      = 
| colors      = 
}}`

  it('rend une chaîne vide, pas le contenu du champ suivant', () => {
    expect(field(QQQ, 'label')).toBe('')
    expect(field(QQQ, 'fandom')).toBe('')
  })

  it('lit toujours correctement un champ renseigné', () => {
    expect(field(QQQ, 'name')).toBe('QQQ')
    expect(field(QQQ, 'years')).toBe('2025–present')
    expect(field(QQQ, 'current')).toContain('[[KB]]')
  })

  it('un champ absent reste null', () => {
    expect(field(QQQ, 'agency')).toBeNull()
  })
})
