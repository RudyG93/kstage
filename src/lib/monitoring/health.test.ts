import { describe, it, expect } from 'vitest'
import { evaluateSourceHealth, type ScrapeLogRow, type SourceSpec } from './health'

const NOW = new Date('2026-07-16T12:00:00Z')
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString()

const row = (
  source: string,
  status: string,
  startedHoursAgo: number,
  details: unknown = null,
): ScrapeLogRow => ({ source, status, started_at: hoursAgo(startedHoursAgo), details })

// Spec réduite pour des tests lisibles (la vraie liste vit dans MONITORED_SOURCES).
const SPECS: SourceSpec[] = [
  { source: 'music_shows', label: 'Music shows', cadenceHours: 12, critical: true },
  { source: 'youtube', label: 'YouTube MVs', cadenceHours: 24, critical: true },
  { source: 'wikipedia', label: 'Wikipedia', cadenceHours: 24, critical: false },
  { source: 'channel_discovery', label: 'Chaînes', cadenceHours: 168, critical: false },
]

describe('evaluateSourceHealth', () => {
  it('règle 1 : deux runs consécutifs non-ok → alerte', () => {
    const { alerts } = evaluateSourceHealth(
      [row('youtube', 'partial', 2), row('youtube', 'error', 26), row('youtube', 'ok', 50)],
      NOW,
      SPECS,
    )
    expect(alerts.some((a) => a.includes('2 passages de suite'))).toBe(true)
  })

  it('règle 1 : partial puis ok → pas d’alerte consécutive', () => {
    const { checks } = evaluateSourceHealth(
      [row('youtube', 'partial', 2), row('youtube', 'ok', 26)],
      NOW,
      SPECS,
    )
    const yt = checks.find((c) => c.source === 'youtube')!
    expect(yt.alerts.filter((a) => a.includes('de suite'))).toEqual([])
  })

  it('règle 2 : stale_alerts du dernier run music_shows → alerte immédiate', () => {
    const { alerts } = evaluateSourceHealth(
      [
        row('music_shows', 'partial', 1, { stale_alerts: ['M Countdown 2026-07-17 sans lineup'] }),
        row('music_shows', 'ok', 13),
        row('youtube', 'ok', 2),
      ],
      NOW,
      SPECS,
    )
    expect(alerts.some((a) => a.includes('M Countdown'))).toBe(true)
    // Un seul run partial → pas d'alerte règle 1 en plus.
    expect(alerts.filter((a) => a.includes('de suite'))).toEqual([])
  })

  it('règle 2 : details malformé (jsonb inattendu) → pas de crash, pas d’alerte', () => {
    const { alerts } = evaluateSourceHealth(
      [
        row('music_shows', 'ok', 1, 'notanobject'),
        row('youtube', 'ok', 2),
        row('music_shows', 'ok', 13, { stale_alerts: 'notanarray' }),
      ],
      NOW,
      SPECS,
    )
    expect(alerts.filter((a) => a.includes('lendemain'))).toEqual([])
  })

  it('règle 3 : source critique sans run ok depuis 2 × cadence → alerte', () => {
    const { alerts } = evaluateSourceHealth(
      [row('youtube', 'partial', 2), row('youtube', 'ok', 60), row('music_shows', 'ok', 1)],
      NOW,
      SPECS,
    )
    expect(alerts.some((a) => a.includes('YouTube MVs : aucun passage réussi depuis 60 h'))).toBe(
      true,
    )
  })

  it('règle 3 : source critique jamais loguée → alerte', () => {
    const { alerts } = evaluateSourceHealth([row('music_shows', 'ok', 1)], NOW, SPECS)
    expect(alerts).toContain('YouTube MVs : aucun passage réussi en 7 jours')
  })

  // `apple_albums` aurait dépassé ses cinq minutes le 2027-01-02, sans laisser une ligne.
  it('règle 3 : une source secondaire peut échouer, pas se taire', () => {
    const wikiAfter = (...rows: ScrapeLogRow[]) =>
      evaluateSourceHealth(rows, NOW, SPECS).checks.find((c) => c.source === 'wikipedia')!
    expect(wikiAfter(row('wikipedia', 'error', 20)).alerts).toEqual([])
    expect(wikiAfter(row('wikipedia', 'ok', 52)).alerts).toEqual([
      'Wikipedia : aucun passage depuis 52 h',
    ])
    expect(wikiAfter()).toMatchObject({
      alerts: ['Wikipedia : aucun passage en 7 jours'],
      silent: false,
      lastRunAt: null,
    })
  })

  it('règle 3 : un robot du lundi peut manquer dans les sept jours qu’on lit', () => {
    const { checks } = evaluateSourceHealth([], NOW, SPECS)
    expect(checks.find((c) => c.source === 'channel_discovery')!.alerts).toEqual([])
  })

  it('tout sain → zéro alerte, checks renseignés', () => {
    const { alerts, checks } = evaluateSourceHealth(
      [row('music_shows', 'ok', 1), row('youtube', 'ok', 2), row('wikipedia', 'ok', 3)],
      NOW,
      SPECS,
    )
    expect(alerts).toEqual([])
    expect(checks).toHaveLength(4)
    expect(checks.map((c) => c.lastStatus)).toEqual(['ok', 'ok', 'ok', null])
  })

  it('les rows arrivent non triées → le plus récent gagne quand même', () => {
    const { checks } = evaluateSourceHealth(
      [row('youtube', 'ok', 26), row('youtube', 'partial', 2)],
      NOW,
      SPECS,
    )
    const yt = checks.find((c) => c.source === 'youtube')!
    expect(yt.lastStatus).toBe('partial')
    expect(yt.lastOkAt).toBe(hoursAgo(26))
  })
})
