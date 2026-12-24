import { describe, expect, it } from 'vitest'
import { summarizeRun } from './run-summary'

describe('summarizeRun', () => {
  it('additionne les clips de toutes les chaînes', () => {
    const details = {
      results: { a: { inserted: 2, units: 1 }, b: { inserted: 1 } },
      failedSources: ['x'],
      quotaExhausted: false,
    }
    expect(summarizeRun('youtube', 'ok', details, null)).toBe(
      '3 nouveaux clips · 1 chaîne illisible',
    )
  })

  it('dit que Fandom refuse, et compte les avatars parmi les images de groupes', () => {
    const details = { photos: { refused: 5 }, banners: { avatars: 9 } }
    expect(summarizeRun('refresh_images', 'ok', details, null)).toBe(
      '9 images de groupes · Fandom refuse de donner ses photos',
    )
  })

  it('dit quand il n’y a rien de nouveau', () => {
    expect(summarizeRun('wikipedia', 'ok', { inserted: 0 }, null)).toBe('rien de nouveau')
    expect(summarizeRun('inconnu', 'ok', null, null)).toBe('rien de nouveau')
  })

  it('un échec se voit, avec ou sans message', () => {
    expect(summarizeRun('wikipedia', 'error', null, 'HTTP 403')).toBe('erreur : HTTP 403')
    expect(summarizeRun('wikipedia', 'error', 'pas un objet', null)).toBe('échec')
  })
})
