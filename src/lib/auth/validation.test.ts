import { describe, it, expect } from 'vitest'
import { validatePassword, validateSignup } from './validation'

describe('validatePassword', () => {
  it('rejette moins de 15 caractères', () => {
    expect(validatePassword('Abcdefghij1234')).not.toBeNull()
  })

  it('accepte une phrase, sans exiger majuscule ni chiffre', () => {
    expect(validatePassword('mon groupe prefere')).toBeNull()
  })
})

describe('validateSignup', () => {
  const base = {
    email: 'fan@kstage.app',
    username: 'remilio',
    password: 'mon groupe prefere',
  }

  it('accepte un formulaire valide et renvoie le username normalisé', () => {
    expect(validateSignup(base)).toEqual({ username: 'remilio' })
  })

  it('rejette un email invalide', () => {
    expect(validateSignup({ ...base, email: 'nope' })).toEqual({
      error: expect.any(String),
    })
  })

  it('rejette un username invalide', () => {
    expect(validateSignup({ ...base, username: 'a' })).toEqual({
      error: expect.any(String),
    })
  })

  it('rejette un password faible', () => {
    expect(validateSignup({ ...base, password: 'weak' })).toEqual({
      error: expect.any(String),
    })
  })
})
