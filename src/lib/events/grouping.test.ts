import { describe, it, expect } from 'vitest'
import { clusterByGroup, foldEvents, lineupLabel } from './grouping'
import type { UpcomingEvent } from './queries'
import { translatorFor } from '@/lib/i18n/dictionaries'

const t = translatorFor('en')

// Fixture music_show réaliste (paires prod : Music Bank 2026-07-10, 5 groupes,
// même title/start_at/source carrd — cf. JOURNAL 2026-07-05).
const show = (
  id: string,
  groupName: string,
  {
    title = 'Music Bank',
    start_at = '2026-07-10T08:00:00Z',
    source_url = 'https://liveshowupdatess.carrd.co/',
    stage_url = null as string | null,
    episode_number = null as number | null,
    type = 'music_show',
    slug = null as string | null,
  } = {},
) =>
  ({
    id,
    group_id: `gid-${groupName.toLowerCase()}`,
    type,
    title,
    start_at,
    source_url,
    stage_url,
    episode_number,
    slug,
    groups: { slug: groupName.toLowerCase(), name: groupName },
  }) as unknown as UpcomingEvent

describe('foldEvents', () => {
  it('fusionne un épisode à 5 groupes en 1 carte avec lineup (cas prod 2026-07-10)', () => {
    const events = ['ATEEZ', 'Hearts2Hearts', 'izna', 'MEOVV', 'RIIZE'].map((g, i) =>
      show(`e${i}`, g),
    )
    const grouped = foldEvents(events)
    expect(grouped).toHaveLength(1)
    expect(grouped[0].id).toBe('e0') // représentant = 1re occurrence
    expect(grouped[0].lineup?.map((e) => e.groups?.name)).toEqual([
      'ATEEZ',
      'Hearts2Hearts',
      'izna',
      'MEOVV',
      'RIIZE',
    ])
  })

  it('post-enrichissement mixte : les lignes avec stage_url fusionnent AUSSI (page épisode)', () => {
    // Depuis /show/[show]/[day], toutes les rows music_show routent en interne
    // — leurs stages vivent DANS la page épisode, plus besoin de cartes
    // individuelles vers YouTube.
    const events = [
      show('a', 'ATEEZ', { stage_url: 'https://www.youtube.com/watch?v=abc' }),
      show('b', 'Hearts2Hearts'),
      show('c', 'izna', { stage_url: 'https://youtu.be/def' }),
      show('d', 'MEOVV'),
      show('e', 'RIIZE'),
    ]
    const grouped = foldEvents(events)
    expect(grouped).toHaveLength(1)
    expect(grouped[0].lineup?.map((e) => e.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  // « 2026 Winter With US », chantée par six des nôtres, tenait six lignes du 1er décembre.
  it('une chanson à plusieurs : une ligne, et tous les noms', () => {
    const song = (id: string, name: string, title = 'Lowkey') =>
      show(id, name, {
        type: 'release',
        title,
        source_url: 'https://kpop.fandom.com/wiki/Lowkey',
      })
    const grouped = foldEvents([
      song('p', 'PLAVE'),
      show('o', 'ONF', { type: 'release', title: 'White', source_url: 'https://x/White' }),
      song('r', 'RIIZE'),
      song('a', 'Apink', 'Chorong – Lowkey'),
    ])
    expect(grouped.map((e) => e.id)).toEqual(['p', 'o'])
    expect(grouped[0].lineup?.map((e) => e.id)).toEqual(['p', 'r', 'a'])
    expect(grouped[1].lineup).toBeUndefined()
  })

  it('episode_number : premier non-null du lineup exposé sur le représentant', () => {
    const events = [
      show('a', 'ATEEZ'),
      show('b', 'RIIZE', { episode_number: 328 }),
      show('c', 'izna'),
    ]
    const [rep] = foldEvents(events)
    expect(rep.episode_number).toBe(328)
  })

  it('pass-through : seuls les music_show fusionnent, tri global intact', () => {
    const events = [
      show('mv1', 'aespa', {
        type: 'mv',
        title: 'Whiplash',
        start_at: '2026-07-09T09:00:00Z',
        slug: 'whiplash',
      }),
      show('mb1', 'ATEEZ'),
      show('mb2', 'RIIZE'),
      show('anniv', 'ILLIT', {
        type: 'anniversary',
        title: 'Debut day',
        start_at: '2026-07-11T00:00:00Z',
      }),
      show('ink1', 'aespa', { title: 'Inkigayo', start_at: '2026-07-12T06:50:00Z' }),
      show('ink2', 'izna', { title: 'Inkigayo', start_at: '2026-07-12T06:50:00Z' }),
    ]
    const grouped = foldEvents(events)
    expect(grouped.map((e) => e.id)).toEqual(['mv1', 'mb1', 'anniv', 'ink1'])
    expect(grouped.find((e) => e.id === 'mb1')?.lineup).toHaveLength(2)
    expect(grouped.find((e) => e.id === 'ink1')?.lineup).toHaveLength(2)
    expect(grouped.find((e) => e.id === 'mv1')?.lineup).toBeUndefined()
  })

  it('doublon DB par (groupe, épisode) : la row enrichie gagne (défense en profondeur)', () => {
    // Régression historique (prod 2026-07-02, corrigée par la migration 0039) :
    // chaque groupe avait une row carrd ET une row enrichie pour le même
    // épisode. La dédup display-level est conservée en garde-fou.
    const events = [
      show('a-carrd', 'ATEEZ'),
      show('a-stage', 'ATEEZ', { stage_url: 'https://www.youtube.com/watch?v=abc' }),
      show('b-stage', 'RIIZE', { stage_url: 'https://www.youtube.com/watch?v=def' }),
      show('b-carrd', 'RIIZE'),
    ]
    const grouped = foldEvents(events)
    // La dédup garde la row ENRICHIE par (groupe, épisode), puis les deux
    // fusionnent en une carte épisode (routage interne).
    expect(grouped).toHaveLength(1)
    expect(grouped[0].lineup?.map((e) => e.id).sort()).toEqual(['a-stage', 'b-stage'])
  })

  it('singleton : pas de champ lineup → rendu identique à aujourd’hui', () => {
    const [rep] = foldEvents([show('solo', 'ATEEZ')])
    expect(rep.lineup).toBeUndefined()
    expect(rep.id).toBe('solo')
  })

  it('liste vide → liste vide', () => {
    expect(foldEvents([])).toEqual([])
  })
})

describe('lineupLabel', () => {
  it('1 nom → tel quel', () => {
    expect(lineupLabel(['ATEEZ'], t)).toBe('ATEEZ')
  })
  it('3 noms → liste complète sans suffixe', () => {
    expect(lineupLabel(['ATEEZ', 'RIIZE', 'izna'], t)).toBe('ATEEZ, RIIZE, izna')
  })
  it('5 noms → 3 listés & 2 more', () => {
    expect(lineupLabel(['ATEEZ', 'RIIZE', 'izna', 'MEOVV', 'Hearts2Hearts'], t)).toBe(
      'ATEEZ, RIIZE, izna & 2 more',
    )
  })
})

describe('time-shift carrd (fix 2026-07-12)', () => {
  it('même épisode à deux heures du même jour KST → une seule carte', () => {
    // Cas prod réel : Music Core 954 du 11/07, carrd passé de 15:15 à 15:20 KST
    // → 2 rows par groupe. La fusion par jour KST n'en montre qu'une.
    const events = [
      show('a-1515', 'i-dle', { title: 'Music Core', start_at: '2026-07-11T06:15:00Z' }),
      show('a-1520', 'i-dle', { title: 'Music Core', start_at: '2026-07-11T06:20:00Z' }),
      show('b-1515', 'BABYMONSTER', { title: 'Music Core', start_at: '2026-07-11T06:15:00Z' }),
      show('b-1520', 'BABYMONSTER', { title: 'Music Core', start_at: '2026-07-11T06:20:00Z' }),
    ]
    const grouped = foldEvents(events)
    expect(grouped).toHaveLength(1)
    expect(grouped[0].lineup).toHaveLength(2) // un par groupe, pas quatre
  })
})

describe('clusterByGroup', () => {
  const e = (id: string, group: string, at: string) => ({
    id,
    group_id: group,
    start_at: at,
    groups: { name: group },
  })
  it("rapproche les events d'un même groupe, ancrés au premier, ordre stable sinon", () => {
    const day = [
      e('a', 'youngposse', '2026-07-13T00:00:00Z'),
      e('b', 'dailydirection', '2026-07-13T09:00:00Z'),
      e('c', 'youngposse', '2026-07-13T12:00:00Z'),
      e('d', 'qwer', '2026-07-13T15:00:00Z'),
    ]
    expect(clusterByGroup(day).map((x) => x.id)).toEqual(['a', 'c', 'b', 'd'])
  })
  it('sans doublon de groupe : ordre inchangé', () => {
    const day = [e('a', 'g1', '1'), e('b', 'g2', '2')]
    expect(clusterByGroup(day).map((x) => x.id)).toEqual(['a', 'b'])
  })
})
