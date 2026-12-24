import { describe, it, expect } from 'vitest'
import { fakeDb } from '../../../../tests/helpers/fake-db'
import { closeQueues, debutGateDecision, whoGrew, type DebutCandidatePayload } from './ingest'
import { passesConfidenceGate } from '@/lib/notifications/comebacks'

// GATE DE SORTIE Phase 3 (audit §12) — testé DANS LES DEUX SENS :
// « un candidat fiable passe de la détection à la publication de ses premiers
// MVs sans intervention, tandis qu'un cas ambigu ne peut ni être publié ni
// déclencher de notification. »

const yt = (subs: number) => ({ channelId: 'UC123', subs })

describe('debutGateDecision (le score/quarantaine — pur)', () => {
  it('SENS FIABLE : date concrète + chaîne vérifiée 50k subs → auto-create monitored', () => {
    const d = debutGateDecision({ debutDate: '2026-08-01', ytVerified: yt(50_000) }, 0)
    expect(d).toEqual({ autoCreate: true, confidence: 'monitored' })
  })

  it('fiable via Deezer seul (pas de chaîne) → auto-create mais QUARANTAINE candidate', () => {
    const d = debutGateDecision({ debutDate: '2026-08-01', ytVerified: null }, 12_000)
    expect(d).toEqual({ autoCreate: true, confidence: 'candidate' })
  })

  // Règle changée le 2026-08-24 : exiger une date DANS TOUS LES CAS biaisait la
  // porte contre les SOLISTES — une fiche fandom de membre parti en solo n'a
  // pas de champ « debut », celle d'un groupe si. 13 candidats à 5 000-85 000
  // fans Deezer (Chanyeol, Suga, Cha Eun Woo, Taeyong…) dormaient en pending
  // pour cette seule raison.
  it('audience FORTE sans date → auto-créé (le cas des membres partis en solo)', () => {
    expect(debutGateDecision({ debutDate: null, ytVerified: yt(1_000_000) }, 999_999)).toEqual({
      autoCreate: true,
      confidence: 'monitored',
    })
    // Deezer seul, au-dessus de la barre forte (2 × 5 000).
    expect(debutGateDecision({ debutDate: null, ytVerified: null }, 10_000).autoCreate).toBe(true)
  })

  it('audience NORMALE sans date → toujours pending : la date reste exigée', () => {
    // Juste au-dessus de la barre simple mais sous la barre forte : sans date,
    // il manque un signal de vérification, l'audience ne le compense pas.
    expect(debutGateDecision({ debutDate: null, ytVerified: yt(15_000) }, 6_000).autoCreate).toBe(
      false,
    )
    expect(debutGateDecision({ debutDate: null, ytVerified: null }, 9_999).autoCreate).toBe(false)
  })

  it('SENS AMBIGU : audience sous les seuils (YT 9 999, Deezer 4 999) → pending', () => {
    expect(debutGateDecision({ debutDate: '2026-08-01', ytVerified: yt(9_999) }, 4_999)).toEqual({
      autoCreate: false,
      confidence: 'monitored',
    })
    expect(debutGateDecision({ debutDate: '2026-08-01', ytVerified: null }, 0).autoCreate).toBe(
      false,
    )
  })
})

describe('whoGrew : un groupe jugé trop tôt a droit à une deuxième lecture', () => {
  const candidate = (name: string, subs: number, debutDate: string | null = '2026-10-13') => ({
    id: name,
    payload: { name, debutDate, ytVerified: { channelId: name, subs } } as DebutCandidatePayload,
  })

  it('A2O LITE : 1 340 abonnés la veille, 210 000 ensuite → elle entre', () => {
    const waiting = [candidate('A2O LITE', 1_340), candidate('petit groupe', 900)]
    const now = new Map([
      ['A2O LITE', 210_000],
      ['petit groupe', 1_100],
    ])
    const grown = whoGrew(waiting, now)
    expect(grown.map((row) => row.id)).toEqual(['A2O LITE'])
    // L'audience relue remplace l'ancienne : c'est elle qui sera enregistrée.
    expect(grown[0].payload.ytVerified?.subs).toBe(210_000)
  })

  it('trois au plus, les plus suivis d’abord ; une chaîne disparue ne compte pas', () => {
    const names = ['a', 'b', 'c', 'd', 'fermée']
    const now = new Map([
      ['a', 20_000],
      ['b', 90_000],
      ['c', 50_000],
      ['d', 70_000],
    ])
    const grown = whoGrew(
      names.map((name) => candidate(name, 15_000)),
      now,
    )
    expect(grown.map((row) => row.id)).toEqual(['b', 'd', 'c'])
  })
})

describe('closeQueues : ajouté une fois, trié partout', () => {
  it('N.TOP, ajouté depuis les émissions, quitte aussi la file Fandom', async () => {
    const debut_candidates = [
      { id: 'a', page_title: 'N.TOP', status: 'pending', payload: { name: 'N.TOP' } },
      { id: 'b', page_title: 'ADAP', status: 'pending', payload: { name: 'ADAP' } },
    ]
    const lineup_unmatched = [
      { name_norm: 'ntop', display_name: 'N.Top', status: 'pending' },
      { name_norm: 'adap', display_name: 'ADAP', status: 'pending' },
    ]
    await closeQueues(fakeDb({ debut_candidates, lineup_unmatched }), 'N.TOP', 'g1')
    expect(debut_candidates.map((row) => row.status)).toEqual(['created', 'pending'])
    expect(lineup_unmatched.map((row) => row.status)).toEqual(['created', 'pending'])
  })
})

describe('gate de bout en bout : la quarantaine tient (composition avec les builders)', () => {
  it('un groupe candidate ne peut RIEN notifier, même un event confirmed', () => {
    // Le chemin Deezer-seul crée en candidate → ses events sont bloqués par le
    // gate partagé des 2 builders (comebacks + digest), tous statuts confondus.
    const { confidence } = debutGateDecision({ debutDate: '2026-08-01', ytVerified: null }, 12_000)
    expect(confidence).toBe('candidate')
    for (const status of ['confirmed', 'tentative']) {
      expect(passesConfidenceGate({ confidence, status, sourceType: 'kpopofficial' })).toBe(false)
    }
  })

  it('le chemin fiable (monitored) notifie ses MVs youtube_api — zéro intervention', () => {
    const { confidence } = debutGateDecision({ debutDate: '2026-08-01', ytVerified: yt(50_000) }, 0)
    expect(confidence).toBe('monitored')
    // Le MV backfillé depuis la chaîne vérifiée est notifiable immédiatement.
    expect(
      passesConfidenceGate({ confidence, status: 'confirmed', sourceType: 'youtube_api' }),
    ).toBe(true)
    expect(
      passesConfidenceGate({ confidence, status: 'tentative', sourceType: 'youtube_api' }),
    ).toBe(true)
    // Mais une rumeur wikipedia tentative sur ce même groupe reste muette.
    expect(passesConfidenceGate({ confidence, status: 'tentative', sourceType: 'wikipedia' })).toBe(
      false,
    )
  })
})
