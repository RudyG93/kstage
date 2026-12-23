import { describe, expect, it } from 'vitest'
import { teaserFor } from './teaser-ingest'
import type { Teaser } from './teasers'

const teaser = (id: string, over: Partial<Teaser> = {}): Teaser => ({
  groupSlug: 'onf',
  videoUrl: `https://www.youtube.com/watch?v=${id}`,
  imageUrl: '',
  publishedAt: '2026-12-20T15:00:00Z',
  title: 'NOCTURNE',
  release: null,
  ...over,
})
const nocturne = {
  title: 'ONF 10th Mini Album – NOCTURNE (2027)',
  start_at: '2027-01-11T09:00:00Z',
}

describe('teaserFor', () => {
  it('prend le plus récent', () => {
    const older = teaser('a')
    const newer = teaser('b', { publishedAt: '2026-12-28T15:00:00Z' })
    expect(teaserFor(nocturne, [newer, older], true)).toBe(newer)
  })

  it('reconnaît un teaser daté à sa date, même si le titre diffère', () => {
    const single = teaser('a', {
      title: 'Title track',
      release: { startAt: '2027-01-11T09:00:00Z', hasTime: true },
    })
    const other = teaser('b', {
      title: 'Japanese single',
      release: { startAt: '2027-02-03T15:00:00Z', hasTime: true },
    })
    expect(teaserFor(nocturne, [other, single], false)).toBe(single)
  })

  it('avec plusieurs sorties en vue, un teaser sans date doit porter le même titre', () => {
    const same = teaser('b')
    expect(teaserFor(nocturne, [same], false)).toBe(same)
    expect(teaserFor(nocturne, [teaser('a', { title: 'Autre' })], false)).toBeNull()
    expect(teaserFor(nocturne, [teaser('a', { title: 'Autre' })], true)).not.toBeNull()
  })

  it('ignore les teasers d’une sortie passée', () => {
    const old = teaser('a', { publishedAt: '2026-09-01T15:00:00Z' })
    const after = teaser('b', { publishedAt: '2027-01-12T15:00:00Z' })
    expect(teaserFor(nocturne, [old, after], true)).toBeNull()
  })
})
