import { describe, expect, it } from 'vitest'
import { TRIGGERABLE_CRONS } from '@/lib/health/remedies'
import { MONITORED_SOURCES, type SourceCheck } from './health'
import { ROBOTS, robotStatus, type Robot } from './robots'

const check = (source: string, over: Partial<SourceCheck> = {}): SourceCheck => ({
  source,
  label: source,
  silent: false,
  lastRunAt: '2026-12-24T01:00:00Z',
  lastStatus: 'ok',
  lastOkAt: '2026-12-24T01:00:00Z',
  alerts: [],
  ...over,
})

const robot: Robot = { name: 'x', does: '', every: '', sources: ['a', 'b'] }

describe('ROBOTS', () => {
  it('couvre toutes les sources surveillées, chacune une seule fois', () => {
    const covered = ROBOTS.flatMap((r) => r.sources).sort()
    expect(covered).toEqual(MONITORED_SOURCES.map((s) => s.source).sort())
  })

  it('propose toutes les tâches que l’on peut lancer', () => {
    const crons = ROBOTS.flatMap((r) => r.cron ?? []).sort()
    expect(crons).toEqual([...TRIGGERABLE_CRONS].sort())
  })
})

describe('robotStatus', () => {
  it('tout va bien : dernier passage le plus récent', () => {
    const status = robotStatus(robot, [
      check('a'),
      check('b', { lastRunAt: '2026-12-24T03:00:00Z' }),
    ])
    expect(status).toEqual({ state: 'ok', lastRunAt: '2026-12-24T03:00:00Z', alerts: [] })
  })

  it('une source secondaire en erreur : à surveiller, pas en panne', () => {
    expect(robotStatus(robot, [check('a'), check('b', { lastStatus: 'error' })]).state).toBe(
      'watch',
    )
  })

  it('toutes en erreur : en panne', () => {
    const checks = [check('a', { lastStatus: 'error' }), check('b', { lastStatus: 'error' })]
    expect(robotStatus(robot, checks).state).toBe('down')
  })

  it('une source indispensable muette : en panne ; une simple alerte : à surveiller', () => {
    const silent = [check('a', { silent: true, alerts: ['muette'] }), check('b')]
    expect(robotStatus(robot, silent).state).toBe('down')
    const alert = [check('a', { alerts: ['programme introuvable'] }), check('b')]
    expect(robotStatus(robot, alert).state).toBe('watch')
  })

  it('jamais passé', () => {
    expect(robotStatus(robot, []).state).toBe('never')
  })
})
