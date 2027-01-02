import { describe, expect, it } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { clipChanges, unlinkDeadStages } from './dead-clips'

const clip = (id: string, goneAt: string | null = null) => ({
  id,
  title: `clip ${id}`,
  source_url: `https://www.youtube.com/watch?v=${id.padEnd(11, '_')}`,
  video_gone_at: goneAt,
  video_blocked_in: null,
  groups: { name: 'N-ID' },
})
const living = (...ids: string[]) => new Map(ids.map((id) => [id.padEnd(11, '_'), [] as string[]]))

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

describe('unlinkDeadStages', () => {
  const url = (id: string) => `https://www.youtube.com/watch?v=${id.padEnd(11, '_')}`
  const stage = (id: string, more = {}) => ({
    id,
    type: 'music_show',
    hidden: false,
    title: 'Inkigayo',
    start_at: '2026-07-12T06:25:00Z',
    stage_url: url(id) as string | null,
    stage_title: 'i-dle - Crow' as string | null,
    stage_alt_url: null as string | null,
    video_blocked_in: null as string[] | null,
    groups: { name: 'i-dle' },
    ...more,
  })

  it('garde le passage, et retire la vidéo devenue privée', async () => {
    const events = [stage('a'), stage('b')]
    const { gone } = await unlinkDeadStages(fakeDb({ events }), 'clé', async () => ({
      living: living('a'),
      units: 1,
    }))
    expect(gone).toEqual(['i-dle — Inkigayo 2026-07-12'])
    expect(events.map(({ stage_url, stage_title }) => Boolean(stage_url && stage_title))).toEqual([
      true,
      false,
    ])
  })

  // MBC et SBS, au Japon : chaque nuit, où s'ouvre chacune, et si l'autre vidéo existe encore.
  it('retient les pays où chacune est bloquée, et oublie une autre vidéo disparue', async () => {
    const events = [
      stage('a', { stage_alt_url: url('c') }),
      stage('b', { stage_alt_url: url('d'), video_blocked_in: ['JP'] }),
    ]
    const answer = new Map([...living('b', 'd'), ['a'.padEnd(11, '_'), ['JP']] as const])
    const run = () =>
      unlinkDeadStages(fakeDb({ events }), 'clé', async () => ({ living: answer, units: 1 }))
    expect((await run()).blocked).toBe(2)
    expect(events.map((e) => [e.video_blocked_in, e.stage_alt_url])).toEqual([
      [['JP'], null],
      [[], url('d')],
    ])
    expect((await run()).blocked).toBe(0)
  })
})
