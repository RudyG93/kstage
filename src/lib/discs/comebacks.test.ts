import { expect, it } from 'vitest'
import { withComebacks } from './comebacks'
import type { ShownDisc } from './merge'

const disc = (title: string, released_on: string): ShownDisc => ({
  key: `${title} ${released_on}`,
  title,
  kind: 'ep',
  released_on,
  spotifyId: null,
  apple: null,
})
const release = (slug: string | null, title: string, day: string) => ({
  slug,
  title,
  start_at: `${day}T09:00:00Z`,
})
const pages = (discs: ShownDisc[], releases: ReturnType<typeof release>[], group = 'A2O SOUL') =>
  withComebacks(discs, releases, group).map(({ comeback }) => comeback)

it('mène à la page du disque, même daté de la veille', () => {
  const discs = [disc('LEMONADE', '2026-05-28'), disc('Armageddon', '2024-05-27')]
  const releases = [release('aespa-lemonade', 'aespa 2nd Album – LEMONADE (2026)', '2026-05-29')]
  expect(pages(discs, releases, 'aespa')).toEqual(['aespa-lemonade', null])
})

it('à chaque « Superstar » sa page : le single d’octobre, puis l’EP de novembre', () => {
  const discs = [disc('Superstar', '2026-11-09'), disc('Superstar', '2026-10-13')]
  const releases = [
    release('superstar', 'Superstar', '2026-10-13'),
    release('superstar-2', 'Superstar', '2026-11-09'),
  ]
  expect(pages(discs, releases)).toEqual(['superstar-2', 'superstar'])
})

it('deux sorties du même nom à deux jours d’écart : la plus proche', () => {
  const releases = [release('far', 'Zoom', '2026-12-07'), release('near', 'Zoom', '2026-12-09')]
  expect(pages([disc('Zoom', '2026-12-09')], releases)).toEqual(['near'])
  expect(pages([disc('Zoom', '2026-12-09')], releases.toReversed())).toEqual(['near'])
})

it('pas encore d’adresse : pas de lien', () => {
  expect(pages([disc('Zoom', '2026-12-09')], [release(null, 'Zoom', '2026-12-09')])).toEqual([null])
})
