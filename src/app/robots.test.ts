import { expect, it } from 'vitest'
import robots from './robots'

/** Comme un robot poli : la règle la plus longue l'emporte, à égalité c'est oui. */
function mayRead(agent: string, path: string): boolean {
  const groups = [robots().rules].flat()
  const named = groups.find(({ userAgent }) => [userAgent].flat().includes(agent))
  const rules = named ?? groups.find(({ userAgent }) => userAgent === '*')
  const longest = (patterns: string | string[] | undefined) =>
    Math.max(
      -1,
      ...[patterns ?? []]
        .flat()
        .filter((pattern) => path.startsWith(pattern))
        .map((pattern) => pattern.length),
    )
  return longest(rules?.allow) >= longest(rules?.disallow)
}

it('un moteur de recherche lit chaque page une fois, pas ses variantes', () => {
  for (const path of ['/', '/calendar', '/groups', '/groups/aespa', '/mvs', '/mv/x', '/search'])
    expect([path, mayRead('Googlebot', path)]).toEqual([path, true])
  for (const path of [
    '/login?next=/mv/x',
    '/signup?next=/',
    '/calendar?month=2031-05',
    '/search?q=a',
  ])
    expect([path, mayRead('Googlebot', path)]).toEqual([path, false])
})

it('un calendrier filtré partagé sur X ou Discord garde sa carte', () => {
  expect(mayRead('Twitterbot', '/calendar?group=aespa')).toBe(true)
  expect(mayRead('Discordbot', '/calendar?group=aespa')).toBe(true)
  // L'image de la carte a toujours une empreinte dans son adresse.
  expect(mayRead('Googlebot', '/mv/x/opengraph-image?4f2a')).toBe(true)
  expect(mayRead('Twitterbot', '/admin')).toBe(false)
})
