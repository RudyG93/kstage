import { describe, expect, it } from 'vitest'
import { senderKey } from './sender'

describe('senderKey', () => {
  const monday = new Date('2026-12-21T10:00:00Z')

  it('stable dans la journée, différente le lendemain', () => {
    const key = senderKey('203.0.113.7', 'secret', monday)
    expect(senderKey('203.0.113.7', 'secret', new Date('2026-12-21T23:00:00Z'))).toBe(key)
    expect(senderKey('203.0.113.7', 'secret', new Date('2026-12-22T10:00:00Z'))).not.toBe(key)
  })

  it('ne contient pas l’adresse, et dépend de la clé', () => {
    const key = senderKey('203.0.113.7', 'secret', monday)
    expect(key).toMatch(/^[0-9a-f]{64}$/)
    expect(senderKey('203.0.113.7', 'autre', monday)).not.toBe(key)
    expect(senderKey('203.0.113.8', 'secret', monday)).not.toBe(key)
  })
})
