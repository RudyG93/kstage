import { expect, it } from 'vitest'
import { stagesIn } from './stage-video'

const stage = (more = {}) => ({
  id: 'music-core',
  stage_url: 'https://youtu.be/scene',
  stage_alt_url: 'https://youtu.be/plan-large' as string | null,
  video_blocked_in: ['JP'] as string[] | null,
  ...more,
})
const seenFrom = (country: string | null, more = {}) => {
  const [{ stage_url, isBlocked }] = stagesIn([stage(more)], country)
  return [stage_url, isBlocked]
}

// MBC et SBS bloquent leurs scènes au Japon : 636 passages sur 1 429 y ouvraient une page vide.
it('au Japon, l’autre vidéo du passage ; sinon, la page dit qu’elle est bloquée', () => {
  expect(seenFrom('FR')).toEqual(['https://youtu.be/scene', false])
  expect(seenFrom('JP')).toEqual(['https://youtu.be/plan-large', false])
  expect(seenFrom('JP', { stage_alt_url: null })).toEqual([null, true])
})

it('pays ou blocage inconnus : la scène, comme avant', () => {
  expect(seenFrom(null)).toEqual(['https://youtu.be/scene', false])
  expect(seenFrom('JP', { video_blocked_in: null })).toEqual(['https://youtu.be/scene', false])
  // Pas encore de vidéo : rien n'est bloqué, elle arrive.
  expect(seenFrom('JP', { stage_url: null, stage_alt_url: null })).toEqual([null, false])
})
