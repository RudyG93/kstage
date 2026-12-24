import { describe, it, expect } from 'vitest'
import { generateShowSlots, isSyntheticSlot, nextEpisodes } from './show-slots'

// Semaine réelle du 13 au 19 juillet 2026 (lundi→dimanche KST) :
// (The Show, mardi, n'est plus hebdo → aucun slot) · Show Champion mer 17:00 = 08:00Z ·
// M Countdown jeu 18:00 = 09:00Z · Music Bank ven 17:00 = 08:00Z ·
// Music Core sam 15:15 = 06:15Z · Inkigayo dim 15:25 = 06:25Z.
const FROM = '2026-07-13T00:00:00.000Z'
const TO = '2026-07-20T00:00:00.000Z'
// now AVANT la fenêtre : le clamp interne « jamais dans le passé » ne mord pas.
const NOW = Date.parse('2026-07-12T00:00:00.000Z')

describe('generateShowSlots', () => {
  it('génère les 5 shows hebdomadaires aux bons instants UTC, sans The Show', () => {
    const slots = generateShowSlots({ fromIso: FROM, toIso: TO, existing: [], nowMs: NOW })
    expect(slots).toHaveLength(5)
    expect(slots.map((s) => s.title)).toEqual([
      'Show Champion',
      'M Countdown',
      'Music Bank',
      'Music Core',
      'Inkigayo',
    ])
    expect(slots[0].start_at).toBe('2026-07-15T08:00:00.000Z') // Show Champion mer 17:00 KST
    expect(slots[3].start_at).toBe('2026-07-18T06:15:00.000Z') // Music Core sam 15:15 KST
    expect(slots.every((s) => s.type === 'music_show' && s.status === 'tentative')).toBe(true)
    expect(slots.every(isSyntheticSlot)).toBe(true)
  })

  it('dédup : un épisode réel du même show le même jour KST remplace le slot', () => {
    const real = {
      type: 'music_show',
      title: 'Music Bank',
      // L'heure réelle peut différer du créneau théorique — seul le jour compte.
      start_at: '2026-07-17T06:15:00.000Z',
    }
    const slots = generateShowSlots({ fromIso: FROM, toIso: TO, existing: [real], nowMs: NOW })
    expect(slots).toHaveLength(4)
    expect(slots.some((s) => s.title === 'Music Bank')).toBe(false)
  })

  it('un épisode réel un AUTRE jour ne consomme pas le slot', () => {
    const real = { type: 'music_show', title: 'Music Bank', start_at: '2026-07-10T08:00:00.000Z' }
    const slots = generateShowSlots({ fromIso: FROM, toIso: TO, existing: [real], nowMs: NOW })
    expect(slots.some((s) => s.title === 'Music Bank')).toBe(true)
  })

  it('préemption 결방 : pas de slot fantôme un jour officiellement déprogrammé (cas réel Inkigayo 08/2026)', () => {
    const slots = generateShowSlots({
      fromIso: FROM,
      toIso: TO,
      existing: [],
      preempted: [{ show_title: 'Inkigayo', kst_day: '2026-07-19' }],
      nowMs: NOW,
    })
    expect(slots).toHaveLength(4)
    expect(slots.some((s) => s.title === 'Inkigayo')).toBe(false)
    // Un autre show du même jour ou le même show un autre jour n'est pas affecté.
    expect(slots.some((s) => s.title === 'Music Core')).toBe(true)
  })

  it('respecte la borne basse : pas de slot avant fromIso (pas de fausse histoire)', () => {
    // From = mercredi 15/07 12:00Z → Show Champion (mer 08:00Z) est passé, il
    // reste 4 shows.
    const slots = generateShowSlots({
      fromIso: '2026-07-15T12:00:00.000Z',
      toIso: TO,
      existing: [],
      nowMs: NOW,
    })
    expect(slots.map((s) => s.title)).toEqual([
      'M Countdown',
      'Music Bank',
      'Music Core',
      'Inkigayo',
    ])
  })

  it('fenêtre invalide ou vide → []', () => {
    expect(generateShowSlots({ fromIso: TO, toIso: FROM, existing: [], nowMs: NOW })).toEqual([])
    expect(generateShowSlots({ fromIso: 'garbage', toIso: TO, existing: [], nowMs: NOW })).toEqual(
      [],
    )
  })

  it('clamp : une borne basse dans le passé est ramenée à maintenant', () => {
    // now = jeudi 16/07 12:00Z → même avec fromIso au lundi, seuls les shows
    // restants de la semaine sortent.
    const slots = generateShowSlots({
      fromIso: FROM,
      toIso: TO,
      existing: [],
      nowMs: Date.parse('2026-07-16T12:00:00.000Z'),
    })
    expect(slots.map((s) => s.title)).toEqual(['Music Bank', 'Music Core', 'Inkigayo'])
  })

  it('les non-music_show existants ne dédupent rien', () => {
    const mv = { type: 'mv', title: 'Music Bank', start_at: '2026-07-17T08:00:00.000Z' }
    const slots = generateShowSlots({ fromIso: FROM, toIso: TO, existing: [mv], nowMs: NOW })
    expect(slots).toHaveLength(5)
  })
})

describe('nextEpisodes', () => {
  // Jeudi 24 décembre 2026, 10 h à Séoul : tout est en pause ou presque.
  const now = Date.parse('2026-12-24T01:00:00Z')
  const off = (show_title: string, ...days: string[]) =>
    days.map((kst_day) => ({ show_title, kst_day }))

  it('saute les semaines annulées et le signale', () => {
    const next = nextEpisodes(
      [
        ...off('M Countdown', '2026-12-24', '2026-12-31'),
        ...off('Music Bank', '2026-12-25', '2027-01-01'),
        ...off('Inkigayo', '2026-12-27', '2027-01-03'),
        ...off('Show Champion', '2026-12-30'),
      ],
      now,
    )
    expect(next.map((e) => [e.showId, e.startAt.slice(0, 10), e.onBreak])).toEqual([
      ['music-core', '2026-12-26', false],
      ['show-champion', '2027-01-06', true],
      ['m-countdown', '2027-01-07', true],
      ['music-bank', '2027-01-08', true],
      ['inkigayo', '2027-01-10', true],
    ])
  })

  it('une émission en cours reste la prochaine', () => {
    const live = Date.parse('2026-10-22T10:00:00Z') // 19 h à Séoul, M Countdown depuis 18 h
    expect(nextEpisodes([], live)[0]).toMatchObject({
      showId: 'm-countdown',
      startAt: '2026-10-22T09:00:00.000Z',
    })
  })
})
