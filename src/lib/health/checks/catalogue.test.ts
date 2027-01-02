import { describe, expect, it, vi } from 'vitest'
import { fakeDb } from '../../../../tests/helpers/fake-db'
import type { HealthContext } from './context'

vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))

const {
  concertsWithoutTickets,
  filedUnderSubUnit,
  groupsWithoutFans,
  linksToAnotherSite,
  misfiledSolos,
  misreadAgencies,
  sharedNames,
  unfoundReleases,
} = await import('./catalogue')

it('sharedNames : un autre nom n’est qu’à un seul artiste', () => {
  const artist = (name: string, name_aliases: string[], part_of: string | null = null) => ({
    name,
    name_aliases,
    part_of,
  })
  const groups = [
    artist('MONSTA X', ['몬스타엑스', '기현']),
    artist('Kihyun', ['기현']),
    artist('Mark Lee', ['Mark']),
    artist('Mark', ['마크']),
    // Deux artistes du même nom, et une sous-unité : rien à corriger.
    artist('Yuna', ['유나']),
    artist('Yuna', []),
    artist('tripleS', ['트리플에스']),
    artist('tripleS Aria', ['트리플에스'], 'triples'),
  ]
  const [check] = sharedNames({ groups } as unknown as HealthContext)
  expect(check.sample).toEqual(['기현 : MONSTA X, Kihyun', 'Mark : Mark Lee, Mark'])
})

it('filedUnderSubUnit : ce que sort Aura est chez tripleS', async () => {
  const groups = [
    { id: 'triples', name: 'tripleS', part_of: null },
    { id: 'aura', name: 'Aura', part_of: 'triples' },
  ]
  const events = [
    { group_id: 'triples', title: 'Dream Drip', hidden: false },
    { group_id: 'aura', title: 'Aura debut', hidden: false },
    { group_id: 'aura', title: 'Un doublon masqué', hidden: true },
  ]
  const ctx = { groups, supabase: fakeDb({ events }) } as unknown as HealthContext
  const [{ count, sample }] = await filedUnderSubUnit(ctx)
  expect([count, sample]).toEqual([1, ['Aura : Aura debut']])
})

it('groupsWithoutFans : vu à la télé, mais seulement la chaîne de son label', async () => {
  const now = new Date('2027-01-02T00:00:00Z')
  const stage = (id: string, group_id: string, start_at: string) => ({
    id,
    group_id,
    type: 'music_show',
    hidden: false,
    start_at,
  })
  const source = (id: string, group_id: string, url: string) => ({
    id,
    type: 'youtube_api',
    group_id,
    url,
    channel_id: null,
    subscriber_count: 1_000_000,
  })
  const supabase = fakeDb({
    events: [
      stage('1', 'exo', '2026-02-01T00:00:00Z'),
      stage('2', 'riize', '2026-02-01T00:00:00Z'),
      stage('3', 'ancien', '2024-02-01T00:00:00Z'),
    ],
    sources: [
      source('1', 'exo', '@SMTOWN'),
      source('2', 'riize', '@SMTOWN'),
      source('3', 'riize', '@RIIZE_official'),
    ],
    members: [],
  })
  const groups = ['exo', 'riize', 'ancien'].map((id) => ({ id, name: id, is_solo: false }))
  const [check] = await groupsWithoutFans({ supabase, groups, now } as unknown as HealthContext)
  expect(check.sample).toEqual(['exo'])
})

describe('unfoundReleases : une sortie qui n’a pas eu lieu', () => {
  const release = (group_id: string, title: string, day: string, more = {}) => ({
    group_id,
    title,
    type: 'release',
    hidden: false,
    apple_music_id: null,
    apple_music_world_id: null,
    start_at: `${day}T09:00:00.000Z`,
    groups: { name: group_id },
    ...more,
  })

  it('UNCHILD reporté est signalé ; un disque ou un clip suffit à lever le doute', async () => {
    const events = [
      release('UNCHILD', 'Ting Ting', '2026-09-24'),
      release('iii', 'WaiT', '2026-09-20'),
      release('NEXZ', 'SAUCIN’', '2026-09-20', { apple_music_id: 1 }),
      release('IVE', 'Hier', '2026-10-13'),
    ]
    const mvRows = [{ group_id: 'iii', type: 'mv', start_at: '2026-09-20T09:01:00.000Z' }]
    const [check] = await unfoundReleases({
      supabase: fakeDb({ events }),
      now: new Date('2026-10-15T00:00:00Z'),
      mvRows,
    } as unknown as HealthContext)
    expect(check.sample).toEqual(['UNCHILD : Ting Ting — 2026-09-24'])
  })
})

it('concertsWithoutTickets : dans le mois, et seulement ceux qui n’ont pas de lien', async () => {
  const concert = (name: string, title: string, day: string, ticket_url: string | null = null) => ({
    id: `${name} ${day}`,
    title,
    type: 'concert',
    hidden: false,
    country: 'Taiwan',
    ticket_url,
    start_at: `${day}T00:00:00+09:00`,
    end_at: `${day}T23:59:00+09:00`,
    groups: { name },
  })
  // Le 1er janvier 2027, avant la recherche du soir.
  const events = [
    concert('NCT 127', 'Taipei — The Redline', '2027-01-02', 'https://ticketplus.com.tw/x'),
    concert('Minho', 'Taipei — MEAN : of feral', '2027-01-02'),
    concert('Jaehyun', 'Taipei — Mute', '2027-04-03'),
  ]
  const [check] = await concertsWithoutTickets({
    supabase: fakeDb({ events }),
    now: new Date('2027-01-01T00:00:00Z'),
  } as unknown as HealthContext)
  expect(check).toMatchObject({
    count: 1,
    sample: ['Minho — MEAN : of feral — Taiwan : Taipei, 2027-01-02'],
  })
})

it('linksToAnotherSite : YUTA et son compte X qui ouvrait KKBOX', () => {
  const groups = [
    {
      name: 'YUTA',
      links: {
        twitter: 'https://www.kkbox.com/jp/artist/1ZNtYbR7SG0cD6UAV1',
        instagram: 'https://www.instagram.com/yuu_taa_1026',
        amazon_music: 'https://music.amazon.co.jp/artists/B01K9JX710',
      },
    },
    { name: 'Bliss', links: null },
  ]
  const [check] = linksToAnotherSite({ groups } as unknown as HealthContext)
  expect(check.sample).toEqual([
    'YUTA : twitter → https://www.kkbox.com/jp/artist/1ZNtYbR7SG0cD6UAV1',
  ])
})

describe('misfiledSolos : un disque chez le groupe et chez le membre', () => {
  const filed = (name: string, title: string, artist_slug: string | null = null) => ({
    group_id: name,
    title,
    start_at: '2026-08-11T09:00:00Z',
    groups: { name, artist_slug },
  })
  const summer = 'JEONG EUNJI (Apink) 5th Mini Album – Summer, I (2026)'
  const uau = 'UAU 2nd Mini Album – Playlist #Your Youth (2026)'

  it('signale le doublon, et le disque de quelqu’un qui a sa page', () => {
    const releases = [
      filed('Apink', summer),
      filed('Eunji', summer, 'eunji'),
      filed('Dreamcatcher', uau),
    ]
    const artists = [
      { name: 'Eunji', name_aliases: ['정은지'] },
      { name: 'UAU', name_aliases: null },
    ]
    expect(misfiledSolos(releases, artists)).toEqual([
      `Apink : ${summer} — aussi chez Eunji`,
      `Dreamcatcher : ${uau}`,
    ])
  })
  it('laisse un duo chez les deux : Jongho, d’ATEEZ, et Suho', () => {
    const duo = [filed('ATEEZ', 'Jongho – In Trouble'), filed('Suho', 'In Trouble', 'suho')]
    expect(misfiledSolos(duo, [{ name: 'Suho', name_aliases: null }])).toEqual([])
  })
  it('laisse Wendy chez Red Velvet : elle n’a pas de page', () => {
    const wendy = filed('Red Velvet', 'WENDY 4th Mini Album – Gleam Hour (2026)')
    expect(misfiledSolos([wendy], [{ name: 'Red Velvet', name_aliases: null }])).toEqual([])
  })
})

it('misreadAgencies : ce qui s’affichait sous IVE, MADEIN et BADVILLAIN', () => {
  const agencies = [
    'Starship Entertainment · International:',
    'BPM Entertainment (2024-2026)',
    '143 EntertainmentB Zone Group',
    "'''KR:''' RBW",
    // Celles-ci s'écrivent vraiment ainsi.
    'Project [ i ]',
    'K-Tigers E&C',
    'F&F Entertainment · Well Entertainment',
    'L!GHTING',
    null,
  ]
  const groups = agencies.map((agency, i) => ({ id: String(i), name: `G${i}`, agency }))
  const [check] = misreadAgencies({ groups } as unknown as HealthContext)
  expect(check.sample).toEqual(agencies.slice(0, 4).map((agency, i) => `G${i} : ${agency}`))
})
