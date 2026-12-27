import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  extractCurrentMembers,
  extractLinks,
  fetchMbEnrichment,
  mbFetch,
  parsePerson,
  pickArtistMatch,
} from './musicbrainz'

// Fixtures TRIMÉES de réponses réelles ws/2 (aespa, fetch du 2026-07-17).

const SEARCH_AESPA = {
  artists: [
    {
      id: 'b51c672b-85e0-48fe-8648-470a2422229f',
      score: 100,
      name: 'aespa',
      'sort-name': 'aespa',
      type: 'Group',
    },
    { id: 'other', score: 60, name: 'Aespa Tribute', 'sort-name': 'Aespa Tribute', type: 'Group' },
  ],
}

const ARTIST_AESPA = {
  name: 'aespa',
  relations: [
    {
      'target-type': 'url',
      type: 'free streaming',
      url: { resource: 'https://open.spotify.com/artist/6YVMFz59CuY7ngCxTxjpxE' },
    },
    {
      'target-type': 'url',
      type: 'free streaming',
      url: { resource: 'https://vk.com/artist/aespa' },
    },
    {
      'target-type': 'url',
      type: 'free streaming',
      url: { resource: 'https://www.deezer.com/artist/113547672' },
    },
    {
      'target-type': 'url',
      type: 'social network',
      url: { resource: 'https://twitter.com/aespa_Official' },
    },
    {
      'target-type': 'url',
      type: 'social network',
      url: { resource: 'https://www.instagram.com/aespa_official/' },
    },
    {
      'target-type': 'url',
      type: 'social network',
      url: { resource: 'https://www.tiktok.com/@aespa_official' },
    },
    {
      'target-type': 'url',
      type: 'social network',
      url: { resource: 'https://www.weibo.com/aespa' },
    },
    {
      'target-type': 'url',
      type: 'streaming',
      url: { resource: 'https://music.apple.com/gb/artist/1540251304' },
    },
    {
      'target-type': 'url',
      type: 'streaming',
      url: { resource: 'https://music.apple.com/us/artist/1540251304' },
    },
    {
      'target-type': 'url',
      type: 'streaming',
      url: { resource: 'https://tidal.com/artist/22211784' },
    },
    {
      'target-type': 'url',
      type: 'youtube',
      url: { resource: 'https://www.youtube.com/channel/UC9GtSLeksfK4yuJ_g1lgQbg' },
    },
    { 'target-type': 'url', type: 'lyrics', url: { resource: 'https://genius.com/artists/Aespa' } },
    {
      'target-type': 'artist',
      type: 'member of band',
      ended: false,
      direction: 'backward',
      artist: { id: 'cb8a4667-0001', name: '지젤' },
    },
    {
      'target-type': 'artist',
      type: 'member of band',
      ended: false,
      direction: 'backward',
      artist: { id: '38aed25b-0002', name: '카리나' },
    },
    {
      'target-type': 'artist',
      type: 'member of band',
      ended: true,
      direction: 'backward',
      artist: { id: 'gone-0003', name: 'Ex Member' },
    },
  ],
}

const PERSON_KARINA = {
  name: '카리나',
  'sort-name': 'KARINA',
  type: 'Person',
  'life-span': { begin: '2000-04-11', end: null, ended: false },
}

describe('pickArtistMatch — match strict', () => {
  it('prend le score 100 au nom normalisé égal', () => {
    expect(pickArtistMatch(SEARCH_AESPA, 'aespa')?.id).toBe('b51c672b-85e0-48fe-8648-470a2422229f')
  })

  it('rejette un score faible même si le nom ressemble', () => {
    expect(pickArtistMatch({ artists: [SEARCH_AESPA.artists[1]] }, 'Aespa Tribute')).toBeNull()
  })

  it('rejette un nom différent malgré un bon score (jamais d’enrichissement ambigu)', () => {
    expect(pickArtistMatch(SEARCH_AESPA, 'TRENDZ')).toBeNull()
  })
})

describe('extractLinks — mapping domaine → clés LinksBar', () => {
  it('mappe les rels réelles vers les clés supportées, première URL par clé', () => {
    const links = extractLinks(ARTIST_AESPA)
    expect(links).toEqual({
      spotify: 'https://open.spotify.com/artist/6YVMFz59CuY7ngCxTxjpxE',
      deezer: 'https://www.deezer.com/artist/113547672',
      twitter: 'https://twitter.com/aespa_Official',
      instagram: 'https://www.instagram.com/aespa_official/',
      tiktok: 'https://www.tiktok.com/@aespa_official',
      weibo: 'https://www.weibo.com/aespa',
      apple_music: 'https://music.apple.com/gb/artist/1540251304',
      tidal: 'https://tidal.com/artist/22211784',
      youtube: 'https://www.youtube.com/channel/UC9GtSLeksfK4yuJ_g1lgQbg',
    })
    // vk.com / genius : domaines non supportés → ignorés.
    expect(Object.values(links)).not.toContain('https://vk.com/artist/aespa')
  })
})

describe('extractCurrentMembers', () => {
  it('garde les member-of-band non terminés seulement', () => {
    const members = extractCurrentMembers(ARTIST_AESPA)
    expect(members.map((m) => m.name)).toEqual(['지젤', '카리나'])
  })
})

describe('parsePerson', () => {
  it('extrait sort-name romanisé + birthday complet (cas réel KARINA)', () => {
    expect(parsePerson(PERSON_KARINA)).toEqual({
      name: '카리나',
      sortName: 'KARINA',
      birthday: '2000-04-11',
    })
  })

  it('les débuts d’un artiste virtuel ne sont pas sa naissance (StelLive)', () => {
    const lize = { name: 'Akane Lize', 'sort-name': 'Akane Lize' }
    expect(parsePerson({ ...lize, 'life-span': { begin: '2023-06-11' } }).birthday).toBeNull()
  })

  it('une année seule n’est pas un birthday', () => {
    expect(
      parsePerson({ name: 'X', 'sort-name': 'X', 'life-span': { begin: '2000' } }).birthday,
    ).toBeNull()
  })
})

describe('pickArtistMatch — garde pays (2026-07-18)', () => {
  it("rejette l'homonyme étranger même à score 100 (cas réel ANTARES italien)", () => {
    const search = {
      artists: [
        {
          id: 'it-1',
          name: 'Antares',
          'sort-name': 'Antares',
          type: 'Group',
          score: 100,
          country: 'IT',
        },
      ],
    }
    expect(pickArtistMatch(search, 'ANTARES')).toBeNull()
  })
  it('accepte un artiste KR ou sans pays renseigné', () => {
    const kr = {
      artists: [{ id: 'kr-1', name: 'ANTARES', type: 'Group', score: 100, country: 'KR' }],
    }
    const noCountry = {
      artists: [{ id: 'x-1', name: 'ANTARES', type: 'Group', score: 100 }],
    }
    expect(pickArtistMatch(kr, 'ANTARES')?.id).toBe('kr-1')
    expect(pickArtistMatch(noCountry, 'ANTARES')?.id).toBe('x-1')
  })
})

// Direction des relations « member of band » — payloads RÉELS de l'API
// (vérifiés le 2026-08-21). Sans ce filtre, la soliste Dayoung recevait
// « WJSN CHOCOME » comme membre, daté de la formation du sous-groupe.
describe('extractCurrentMembers — direction et type d’entité', () => {
  it('page d’un GROUPE : garde les membres (backward / Person)', () => {
    const groupJson = {
      name: 'WJSN : THE BLACK',
      type: 'Group',
      relations: [
        {
          'target-type': 'artist',
          type: 'member of band',
          direction: 'backward',
          ended: false,
          artist: { id: 'p1', name: 'Seola', type: 'Person' },
        },
        {
          'target-type': 'artist',
          type: 'member of band',
          direction: 'backward',
          ended: true,
          artist: { id: 'p2', name: 'Ancienne', type: 'Person' },
        },
      ],
    }
    expect(extractCurrentMembers(groupJson).map((m) => m.name)).toEqual(['Seola'])
  })

  it('page d’une PERSONNE : ne prend PAS ses groupes pour des membres', () => {
    const personJson = {
      name: 'DAYOUNG',
      type: 'Person',
      relations: [
        {
          'target-type': 'artist',
          type: 'member of band',
          direction: 'forward',
          ended: false,
          artist: { id: 'g1', name: '우주소녀', type: 'Group' },
        },
        {
          'target-type': 'artist',
          type: 'member of band',
          direction: 'forward',
          ended: false,
          artist: { id: 'g2', name: '우주소녀 쪼꼬미', type: 'Group' },
        },
      ],
    }
    expect(extractCurrentMembers(personJson)).toEqual([])
  })

  it('rejette une entité ensemble même sans direction renseignée', () => {
    const json = {
      relations: [
        {
          'target-type': 'artist',
          type: 'member of band',
          ended: false,
          artist: { id: 'g3', name: 'Un Groupe', type: 'Group' },
        },
      ],
    }
    expect(extractCurrentMembers(json)).toEqual([])
  })
})

// Le 27/12/2026, le robot attendait jusqu'à 17 secondes après un refus, quand le serveur
// en demandait une : huit artistes lus en quatre minutes.
describe('mbFetch', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('revient une seconde après un refus, sans jamais dépasser une demande par seconde', async () => {
    vi.useFakeTimers()
    const at: number[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        at.push(Date.now())
        return at.length <= 5
          ? new Response('{"error":"busy"}', { status: 503 })
          : Response.json({ id: 'ok' })
      }),
    )
    const answer = mbFetch('/artist/x?fmt=json')
    await vi.runAllTimersAsync()

    expect(await answer).toEqual({ id: 'ok' })
    const gaps = at.slice(1).map((time, i) => time - at[i])
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(1000)
    expect(Math.max(...gaps)).toBeLessThanOrEqual(1500)
  })
})

// Vraies fiches de MusicBrainz, le 27/12/2026, réduites à leurs liens.
const page = (country: string, ...urls: string[]) => ({
  country,
  relations: urls.map((resource) => ({ 'target-type': 'url', url: { resource } })),
})
const TIMT_TOKYO = page(
  'JP',
  'https://open.spotify.com/artist/6JavWK8JRQbZ3oX9nrkSyb',
  'https://twitter.com/bonobonotommy',
  'https://www.facebook.com/timtbeats',
  'https://soundcloud.com/toru-tomikura',
)
const NATTY_LONDON = page(
  'GB',
  'https://www.instagram.com/nattymusic/',
  'https://twitter.com/NattyMusic',
  'https://soundcloud.com/nattymusic/',
)
const NATTY_SEOUL = page(
  'KR',
  'https://www.instagram.com/natty_0530/',
  'https://twitter.com/NToffcl_twt',
  'https://www.youtube.com/channel/UCAiJ79gAil8t-Vbn9LnMJzw/featured',
)

describe('extractLinks : le service se lit sur le nom du site', () => {
  it('YUTA : KKBOX n’est pas X, YouTube Music n’est pas YouTube', () => {
    const yuta = page(
      'KR',
      'https://www.kkbox.com/jp/artist/1ZNtYbR7SG0cD6UAV1',
      'https://music.youtube.com/channel/UCdLSMpdOLijO_JQeRWAj5QQ',
    )
    expect(extractLinks(yuta)).toEqual({
      youtube_music: 'https://music.youtube.com/channel/UCdLSMpdOLijO_JQeRWAj5QQ',
    })
  })
  it('lit toujours x.com', () => {
    expect(extractLinks(page('KR', 'https://x.com/aespa_official'))).toEqual({
      twitter: 'https://x.com/aespa_official',
    })
  })
})

describe('fetchMbEnrichment : le même nom ne suffit pas', () => {
  afterEach(() => vi.unstubAllGlobals())
  /** Leur recherche ne donne pas toujours le pays : c'est ainsi que les homonymes passaient. */
  const enrich = async (
    name: string,
    artist: object,
    links: Record<string, string>,
  ): Promise<Record<string, string> | null> => {
    // Sans la seconde d'attente entre deux demandes.
    vi.stubGlobal('setTimeout', (run: () => void) => run())
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({
        ok: true,
        status: 200,
        json: async () =>
          url.includes('/artist?query') ? { artists: [{ id: 'mb', name, score: 100 }] } : artist,
      })),
    )
    return (await fetchMbEnrichment(name, links))?.links ?? null
  }

  it('TIMT n’a pas les réseaux du beatmaker de Tokyo', async () => {
    const known = { instagram: 'https://www.instagram.com/timt_kr' }
    expect(await enrich('TIMT', TIMT_TOKYO, known)).toBeNull()
    expect(await enrich('TIMT', TIMT_TOKYO, {})).toBeNull()
  })

  it('NATTY : celle de Séoul par son compte, pas le chanteur de reggae', async () => {
    const known = { instagram: 'https://instagram.com/NATTY_0530' }
    expect(await enrich('NATTY', NATTY_LONDON, known)).toBeNull()
    expect(await enrich('NATTY', NATTY_SEOUL, known)).toMatchObject({
      twitter: 'https://twitter.com/NToffcl_twt',
    })
  })

  it('un autre compte Instagram : un homonyme, même coréen', async () => {
    const known = { instagram: 'https://www.instagram.com/une_autre' }
    expect(await enrich('NATTY', NATTY_SEOUL, known)).toBeNull()
  })

  it('aucun compte à comparer : il faut que la fiche dise « Corée »', async () => {
    const bare = (country: string) => page(country, 'https://www.tiktok.com/@natty')
    expect(await enrich('NATTY', bare('KR'), {})).not.toBeNull()
    expect(await enrich('NATTY', bare(''), {})).toBeNull()
  })
})
