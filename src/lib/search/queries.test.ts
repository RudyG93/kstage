import { beforeEach, describe, expect, it, vi } from 'vitest'

// Une base minuscule : ce que la recherche demande, et ce qu'un visiteur lit ensuite.
type Row = Record<string, unknown>
const tables = vi.hoisted(() => ({ rows: {} as Record<string, Record<string, unknown>[]> }))
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/sources/queries', () => ({ getYoutubeFans: async () => new Map() }))
vi.mock('@/lib/supabase/public', () => ({
  createPublicClient: () => ({
    from: (table: string) => {
      let rows = tables.rows[table] ?? []
      const query = {
        select: () => query,
        order: () => query,
        range: () => query,
        gte: (column: string, value: string) => (
          (rows = rows.filter((r) => String(r[column]) >= value)),
          query
        ),
        limit: () => query,
        // « not.in.(mv,release) » ; l'autre forme, « not.is.null », ne trie rien ici.
        not: (column: string, operator: string, values: unknown) => (
          (rows = rows.filter(
            (r) => operator !== 'in' || !String(values).includes(String(r[column])),
          )),
          query
        ),
        is: (column: string, value: unknown) => (
          (rows = rows.filter((r) => (r[column] ?? null) === value)),
          query
        ),
        eq: (column: string, value: unknown) => (
          (rows = rows.filter((r) => r[column] === undefined || r[column] === value)),
          query
        ),
        neq: (column: string, value: unknown) => (
          (rows = rows.filter((r) => r[column] !== value)),
          query
        ),
        in: (column: string, values: readonly unknown[]) => (
          (rows = rows.filter((r) => values.includes(r[column]))),
          query
        ),
        ilike: (column: string, pattern: string) => {
          const words = new RegExp(
            pattern.slice(1, -1).replaceAll('_', '.').replaceAll('%', '.*'),
            'i',
          )
          rows = rows.filter((r) => words.test(String(r[column])))
          return query
        },
        then: (resolve: (answer: { data: Row[]; error: null }) => void) =>
          resolve({ data: rows, error: null }),
      }
      return query
    },
  }),
}))

const { sanitizeIlike, searchAll } = await import('./queries')

const group = (id: string, name: string, over: Row = {}) => ({
  id,
  slug: id,
  artist_slug: null,
  name,
  name_aliases: null,
  ...over,
})
const member = (id: string, group_id: string, stage_name: string, over: Row = {}) => ({
  id,
  group_id,
  slug: id,
  stage_name,
  real_name: null,
  photo_url: null,
  status: 'active',
  canonical_id: null,
  canonical: null,
  groups: { name: group_id },
  ...over,
})
const event = (id: string, group_id: string, type: string, title: string, start_at: string) => ({
  id,
  group_id,
  type,
  title,
  start_at,
  end_at: null,
  groups: { name: group_id },
})

const DAY = 86_400_000
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString()

beforeEach(() => {
  tables.rows = {
    groups: [
      group('bp', 'Blackpink'),
      group('apink', 'Apink'),
      group('jennie', 'Jennie', { artist_slug: 'jennie' }),
      group('seulgi', 'Seulgi', { artist_slug: 'seulgi' }),
      group('ampers-one', 'AMPERS&ONE'),
      group('iu', 'IU', { artist_slug: 'iu' }),
    ],
    members: [
      member('blackpink-jennie', 'bp', 'Jennie', {
        canonical_id: 'jennie',
        canonical: { id: 'jennie', slug: 'jennie', photo_url: 'jennie.webp' },
      }),
      member('blackpink-rose', 'bp', 'Rosé'),
      member('jennie', 'jennie', 'Jennie'),
      member('apink-bomi', 'apink', 'Bomi'),
      member('seulgi', 'seulgi', 'Seulgi'),
      member('aespa-karina', 'aespa', 'Karina', {
        real_name: 'Yu Ji-min',
        other_names: ['카리나', 'カリナ', '유지민'],
      }),
      member('bts-jimin', 'bts', 'Jimin', { other_names: ['지민', '박지민'] }),
    ],
    events: [
      event('mv-go', 'bp', 'mv', 'BLACKPINK - ‘GO’ M/V', inDays(-300)),
      event('mv-15', 'apink', 'mv', 'Apink ‘15th Season’ M/V', inDays(-20)),
      event('mv-seulgi', 'seulgi', 'mv', "SEULGI 'Baby' MV", inDays(-200)),
      event('album', 'iu', 'release', 'Unknown Person', inDays(2)),
      event('deadline', 'bp', 'release', 'Deadline', inDays(-310)),
      event('bailey', 'apink', 'release', 'BAILEY Single – CAN’T KILL ME (2026)', inDays(-100)),
      event('old', 'bp', 'concert', 'Seoul — Deadline', inDays(-10)),
      event('soon', 'bp', 'concert', 'Seoul — Encore', inDays(10)),
    ],
  }
})

const LIMITS = { groups: 5, members: 9, releases: 5, mvs: 6, events: 6 }
const search = async (query: string) => {
  const { groups, members, mvs, releases, events } = await searchAll(query, LIMITS)
  return {
    groups: groups.map(({ name }) => name),
    members: members.map(({ slug }) => slug),
    mvs: mvs.map(({ id }) => id),
    releases: releases.map(({ id }) => id),
    events: events.map(({ id }) => id),
  }
}

describe('searchAll', () => {
  it('« black pink » : ses clips et ses membres, celle qui a sa page comprise, et rien d’Apink', async () => {
    expect(await search('black pink')).toEqual({
      groups: ['Blackpink'],
      members: ['jennie', 'blackpink-rose'],
      mvs: ['mv-go'],
      releases: ['deadline'],
      // À venir d'abord.
      events: ['soon', 'old'],
    })
  })

  it('une sortie se trouve par son titre : annoncée, ou parue l’an dernier', async () => {
    expect((await search('unknown person')).releases).toEqual(['album'])
    // « Lemonade » ne trouvait que des clips : passé un mois, une sortie n'était plus cherchée.
    expect(await search('deadline')).toMatchObject({ releases: ['deadline'], events: ['old'] })
    expect((await search('bailey')).releases).toEqual(['bailey'])
  })

  it('une apostrophe vaut l’autre', async () => {
    expect((await search("can't kill me")).releases).toEqual(['bailey'])
  })

  it('« Séoul » est une ville, pas Seulgi', async () => {
    expect(await search('Séoul')).toEqual({
      groups: [],
      members: [],
      mvs: [],
      releases: [],
      events: ['soon', 'old'],
    })
  })

  it('une faute de frappe trouve quand même, si rien d’autre ne répond', async () => {
    expect(await search('blakpink')).toMatchObject({ groups: ['Blackpink'], mvs: ['mv-go'] })
    expect((await search('karnia')).members).toEqual(['aespa-karina'])
  })

  it('une personne se cherche dans tous ses alphabets, et par son vrai nom', async () => {
    for (const name of ['카리나', '카리', 'カリナ', 'yu jimin']) {
      expect((await search(name)).members, name).toEqual(['aespa-karina'])
    }
    // Son nom de scène passe devant le vrai nom d'une autre.
    expect((await search('jimin')).members).toEqual(['bts-jimin', 'aespa-karina'])
    expect((await search('지민')).members).toEqual(['bts-jimin', 'aespa-karina'])
  })

  it('« blackpink concert », « seoul concert », « concert corée » : des dates, pas seulement un nom', async () => {
    for (const query of [
      'blackpink concert',
      'black pink world tour 2027',
      'dates concert blackpink',
    ]) {
      expect(await search(query), query).toMatchObject({
        groups: ['Blackpink'],
        events: ['soon', 'old'],
      })
    }
    expect((await search('concert séoul')).events).toEqual(['soon', 'old'])
    // Le pays de la base, dans la langue du visiteur.
    const tokyo = event('tokyo', 'apink', 'concert', 'Tokyo — Zero to All', inDays(20))
    tables.rows.events = [
      ...tables.rows.events.map((row) => ({ ...row, country: 'South Korea' })),
      { ...tokyo, country: 'Japan' },
      { ...event('show', 'apink', 'music_show', 'Music Bank', inDays(3)), country: 'Japan' },
    ]
    expect((await search('concert corée')).events).toEqual(['soon', 'old'])
    expect((await search('concert japon')).events).toEqual(['tokyo'])
    expect((await search('apink concert japon')).events).toEqual(['tokyo'])
  })

  it('« blackpink comeback » : ses sorties, et pas celles des autres', async () => {
    expect(await search('blackpink comeback')).toMatchObject({
      groups: ['Blackpink'],
      releases: ['deadline'],
    })
  })

  it('une chanson qui porte ce mot reste trouvée', async () => {
    tables.rows.events.push(
      event('ticket', 'bp', 'mv', "BLACKPINK 'Golden Ticket' M/V", inDays(-5)),
    )
    expect((await search('golden ticket')).mvs).toEqual(['ticket'])
  })

  /** « hyunjin dang » ne trouvait pas « Hyunjin – Dang », rangé chez Stray Kids (2027-01-02). */
  it('le solo d’un membre se trouve par son nom et le titre, sans la ponctuation', async () => {
    tables.rows.events.push(
      event('mantra', 'bp', 'release', 'Jennie – Mantra', inDays(-30)),
      event('tilt', 'apink', 'mv', "IRENE & SEULGI 'TILT' MV", inDays(-40)),
    )
    expect(await search('jennie mantra')).toMatchObject({ releases: ['mantra'] })
    expect(await search('seulgi tilt')).toMatchObject({ mvs: ['tilt'] })
    // Les mots tapés d'abord : rien d'approchant s'ils sont écrits quelque part.
    expect(await search('deadline')).toMatchObject({ releases: ['deadline'] })
  })

  it('« blackpink go » nomme le groupe, même si personne ne s’appelle ainsi', async () => {
    expect((await search('blackpink go')).groups).toEqual(['Blackpink'])
  })
})

describe('sanitizeIlike', () => {
  it('escapes ilike wildcards', () => {
    expect(sanitizeIlike('100%')).toBe('100\\%')
    expect(sanitizeIlike('a_b')).toBe('a\\_b')
    expect(sanitizeIlike('back\\slash')).toBe('back\\\\slash')
  })

  it('strips commas (they break PostgREST .or() strings)', () => {
    expect(sanitizeIlike('aespa, illit')).toBe('aespa  illit')
  })

  it('trims and caps the length', () => {
    expect(sanitizeIlike('  aespa  ')).toBe('aespa')
    expect(sanitizeIlike('x'.repeat(200))).toHaveLength(80)
  })
})
