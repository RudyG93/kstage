import { describe, it, expect } from 'vitest'
import { isOAuthProvider, pickEnabledProviders } from './providers'

describe('pickEnabledProviders', () => {
  it('garde seulement les services actifs, dans notre ordre', () => {
    const settings = { external: { discord: true, google: true, x: false, github: true } }
    expect(pickEnabledProviders(settings).map((p) => p.id)).toEqual(['google', 'discord'])
  })

  it('renvoie une liste vide sur une réponse inattendue', () => {
    expect(pickEnabledProviders(null)).toEqual([])
    expect(pickEnabledProviders({})).toEqual([])
    expect(pickEnabledProviders({ external: { google: 'yes' } })).toEqual([])
  })
})

describe('isOAuthProvider', () => {
  it("n'accepte que les services de la liste", () => {
    expect(isOAuthProvider('google')).toBe(true)
    expect(isOAuthProvider('github')).toBe(false)
    expect(isOAuthProvider('')).toBe(false)
  })
})
