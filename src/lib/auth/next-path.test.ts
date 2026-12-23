import { describe, expect, it } from 'vitest'
import { safeNextPath, withNext } from './next-path'

describe('safeNextPath', () => {
  it.each(['/groups/aespa', '/calendar?month=2027-01', '/mv/drama-aespa'])('accepte %s', (path) => {
    expect(safeNextPath(path)).toBe(path)
  })

  it.each([
    'https://evil.com',
    '//evil.com',
    '/\\evil.com',
    '/\t/evil.com',
    '/.//evil.com',
    'javascript:alert(1)',
    'groups/aespa',
    '',
    undefined,
    null,
    ['/groups', '/mvs'],
  ])('refuse %j (sortie du site)', (value) => {
    expect(safeNextPath(value)).toBeNull()
  })

  it.each(['/', '/login', '/signup/verify?email=a', '/auth/callback?code=x', '/api/e'])(
    'refuse %s (pas une destination)',
    (path) => {
      expect(safeNextPath(path)).toBeNull()
    },
  )

  it('ne confond pas /login et /loginable', () => {
    expect(safeNextPath('/loginable')).toBe('/loginable')
  })
})

describe('withNext', () => {
  it('encode le chemin de retour', () => {
    expect(withNext('/login', '/calendar?month=2027-01')).toBe(
      '/login?next=%2Fcalendar%3Fmonth%3D2027-01',
    )
  })

  it('laisse le lien nu quand il n’y a rien à retenir', () => {
    expect(withNext('/signup', '/')).toBe('/signup')
    expect(withNext('/signup', '//evil.com')).toBe('/signup')
  })
})
