import { expect, it } from 'vitest'
import { isComeback } from './hero'

it.each([
  ['mv', true],
  ['release', true],
  ['music_show', false],
  ['anniversary', false],
  ['concert', false],
] as const)('%s à l’affiche : %s', (type, expected) => {
  expect(isComeback({ type })).toBe(expected)
})
