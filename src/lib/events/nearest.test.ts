import { expect, it } from 'vitest'
import { pickNearest } from './nearest'

const mv = (slug: string, day: string) => ({
  start_at: `2026-06-${day}T09:00:00Z`,
  groups: { slug },
})

it('garde les plus proches, avant comme après, un seul par groupe', () => {
  const events = [
    mv('ive', '20'),
    mv('aespa', '11'),
    mv('aespa', '12'),
    mv('itzy', '08'),
    mv('nct', '01'),
  ]
  expect(pickNearest(events, '2026-06-10T09:00:00Z', 3)).toEqual([
    mv('aespa', '11'),
    mv('itzy', '08'),
    mv('nct', '01'),
  ])
})
