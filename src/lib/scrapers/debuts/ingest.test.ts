import { describe, it, expect } from 'vitest'
import { fakeDb } from '../../../../tests/helpers/fake-db'
import {
  closeQueues,
  debutGateDecision,
  debutRelease,
  memberBehind,
  whoGrew,
  type DebutCandidatePayload,
} from './ingest'
import { isTimeTBA, kstDayKey } from '@/lib/events/date'
import { passesConfidenceGate } from '@/lib/notifications/comebacks'

// GATE DE SORTIE — testé DANS LES DEUX SENS :
// « un candidat fiable passe de la détection à la publication de ses premiers
// MVs sans intervention, tandis qu'un cas ambigu ne peut ni être publié ni
// déclencher de notification. »

const yt = (subs: number) => ({ channelId: 'UC123', subs })

describe('debutGateDecision : qui entre tout seul', () => {
  const enters = (debutDate: string | null, subs: number | null) =>
    debutGateDecision({ debutDate, ytVerified: subs === null ? null : yt(subs) })

  it('sa chaîne vérifiée, avec une date de débuts', () => {
    expect(enters('2026-08-01', 10_000)).toBe(true)
    expect(enters('2026-08-01', 9_999)).toBe(false)
  })
  // La fiche d'un membre parti en solo n'a pas de date de débuts (2026-08-24).
  it('sans date, il en faut le double', () => {
    expect(enters(null, 20_000)).toBe(true)
    expect(enters(null, 15_000)).toBe(false)
  })
  // Bliss (5 081), Nebula (16 790) et Aura (100 314) sont entrés avec les fans
  // Deezer d'artistes étrangers du même nom.
  it('sans chaîne, jamais : les fans Deezer sont peut-être ceux d’un homonyme', () => {
    expect(enters('2026-12-11', null)).toBe(false)
  })
})

describe('debutRelease : le premier disque d’un groupe ajouté', () => {
  it('le bon jour à Séoul, sans heure inventée', () => {
    const release = debutRelease('BEGRITZ', '2026-12-11')
    expect(kstDayKey(release.start_at)).toBe('2026-12-11')
    expect(isTimeTBA(release)).toBe(true)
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

describe('memberBehind : un soliste qu’on connaît déjà', () => {
  const db = fakeDb({
    groups: [
      { id: 'idle', name: 'i-dle', is_solo: false },
      { id: 'ptmrs', name: 'PTMRS', is_solo: false },
    ],
    members: [
      { stage_name: 'Minnie', group_id: 'idle', birthday: '1997-10-23', real_name: null },
      { stage_name: 'Minnie', group_id: 'ptmrs', birthday: null, real_name: null },
    ],
  })
  const wiki = (page: string) => `https://kpop.fandom.com/wiki/${page}`

  it('« Minnie (i-dle) » est la Minnie d’i-dle, pas celle de PTMRS', async () => {
    const found = await memberBehind(db, { name: 'MINNIE', fandomUrl: wiki('Minnie_(i-dle)') })
    expect(found).toMatchObject({ group_id: 'idle', birthday: '1997-10-23' })
  })

  it('sans groupe dans le nom de la page, on ne devine pas', async () => {
    expect(await memberBehind(db, { name: 'Minnie', fandomUrl: wiki('Minnie') })).toBeNull()
    expect(
      await memberBehind(db, { name: 'Minnie', fandomUrl: wiki('Minnie_(singer)') }),
    ).toBeNull()
  })
})

describe('gate de bout en bout : la quarantaine tient (composition avec les builders)', () => {
  it('un groupe candidate ne peut RIEN notifier, même un event confirmed', () => {
    // Ajouté sans chaîne vérifiée → candidate : ses events sont bloqués par le
    // gate partagé des 2 builders (comebacks + digest), tous statuts confondus.
    const confidence = 'candidate'
    for (const status of ['confirmed', 'tentative']) {
      expect(passesConfidenceGate({ confidence, status, sourceType: 'kpopofficial' })).toBe(false)
    }
  })

  it('le chemin fiable (monitored) notifie ses MVs youtube_api — zéro intervention', () => {
    const confidence = 'monitored'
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
