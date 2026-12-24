import { describe, expect, it } from 'vitest'
import { clipChanges } from './dead-clips'

const clip = (id: string, goneAt: string | null = null) => ({
  id,
  title: `clip ${id}`,
  source_url: `https://www.youtube.com/watch?v=${id.padEnd(11, '_')}`,
  video_gone_at: goneAt,
  groups: { name: 'N-ID' },
})
const living = (...ids: string[]) => new Set(ids.map((id) => id.padEnd(11, '_')))

describe('clipChanges', () => {
  it('masque le clip supprimé, laisse les autres', () => {
    const { gone, back } = clipChanges([clip('a'), clip('b')], living('a'))
    expect(gone.map((c) => c.id)).toEqual(['b'])
    expect(back).toEqual([])
  })

  it('remontre un clip remis en ligne, et ne recompte pas un absent déjà connu', () => {
    const rows = [clip('a', '2026-12-01'), clip('b', '2026-12-01')]
    const { gone, back } = clipChanges(rows, living('a'))
    expect(back.map((c) => c.id)).toEqual(['a'])
    expect(gone).toEqual([])
  })

  it('ne vide jamais le site sur une mauvaise réponse', () => {
    const rows = Array.from({ length: 200 }, (_, i) => clip(`v${i}`))
    expect(() => clipChanges(rows, living())).toThrow(/ignorée/)
  })
})
