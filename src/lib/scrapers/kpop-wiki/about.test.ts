import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeDb } from '../../../../tests/helpers/fake-db'
import { refreshAbout } from './about'
import { accountChecker } from './accounts'

type Row = {
  id: string
  agency?: string | null
  fandom_name?: string | null
  links?: Record<string, string>
  debut_date?: string | null
}
const artist = (row: Row, fields: Record<string, string>, isOver = false) => ({
  name: row.id,
  agency: null,
  fandom_name: null,
  links: {},
  debut_date: null,
  isOver,
  ...row,
  wikitext: `{{Infobox\n${Object.entries(fields)
    .map(([key, value]) => `| ${key} = ${value}`)
    .join('\n')}\n}}`,
})
/** Le résumé, et ce que la base contient ensuite. */
async function run(...artists: ReturnType<typeof artist>[]) {
  const rows = artists.map(({ wikitext: _w, isOver: _o, ...row }) => row)
  const summary = await refreshAbout(fakeDb({ groups: rows }), artists, accountChecker())
  return { summary, rows }
}

afterEach(() => vi.unstubAllGlobals())

describe('agence, fandom, débuts', () => {
  it('suivent le wiki ; une fiche illisible n’efface rien', async () => {
    const { summary, rows } = await run(
      artist(
        { id: 'THE BOYZ', agency: 'ONE HUNDRED', fandom_name: 'THE B', debut_date: '2017-12-31' },
        {
          label: '[[78 RECORDS]] {{small|(2026–present)}}<br>[[ONE HUNDRED]] {{small|(2024–2026)}}',
          fandom: 'THE B (더비)',
          debut: 'December 6, 2017<br>November 6, 2019 {{small|(Japan)}}',
        },
      ),
      // ONF fête le 2 août, le wiki dit le 3 : un jour d'écart n'est pas une erreur.
      artist({ id: 'ONF', debut_date: '2017-08-02' }, { debut: 'August 3, 2017' }),
      artist({ id: 'IU' }, { agency: '[[EDAM Entertainment]]', fandom: 'Uaena (유애나)' }),
      artist({ id: 'Tzuyu', agency: 'JYP' }, { agency: '[[JYP]] {{small|(2015–2026)}}' }),
      artist({ id: 'Solar', agency: 'RBW' }, { agency: '{{ubl|RBW}}' }),
      artist({ id: 'KARA', agency: 'DSP' }, { label: '[[DSP]] {{small|(2007–2016)}}' }, true),
    )
    expect(summary).toMatchObject({
      agencies: [
        'THE BOYZ : ONE HUNDRED → 78 RECORDS',
        'IU : — → EDAM Entertainment',
        'Tzuyu : JYP → —',
      ],
      fandoms: ['IU : Uaena'],
      disputedDebuts: [{ id: 'THE BOYZ', name: 'THE BOYZ', wiki: '2017-12-06' }],
    })
    expect(rows.map(({ agency }) => agency)).toEqual([
      '78 RECORDS',
      null,
      'EDAM Entertainment',
      null,
      'RBW',
      'DSP',
    ])
  })
})

it('donne l’agence d’une personne, pas sa maison de disques japonaise', async () => {
  const { summary } = await run(
    artist(
      { id: 'Daesung' },
      {
        agency: "'''KR:'''<br>[[RND Company|D-LABLE]] {{small|(2023–present)}}",
        label: "'''JP:'''<br>Universal Music Japan {{small|(2025–present)}}",
      },
    ),
  )
  expect(summary.agencies).toEqual(['Daesung : — → D-LABLE'])
})

it('sépare deux agences collées, mais ne touche pas à une faute de frappe', async () => {
  const { summary } = await run(
    artist(
      { id: 'WayV', agency: 'Label VSM Entertainment' },
      { label: '[[Label V]]<br>[[SM Entertainment]]' },
    ),
    artist({ id: 'Seungsik', agency: 'Big Stage Company' }, { agency: '[[Big Stage Comapny]]' }),
  )
  expect(summary.agencies).toEqual(['WayV : Label VSM Entertainment → Label V · SM Entertainment'])
})

describe('les comptes', () => {
  /** TikTok, tel qu'il répond : 200 s'il connaît le compte, 400 sinon. */
  const tiktok = (known: readonly string[], status = 400) => {
    const asked: string[] = []
    vi.stubGlobal('fetch', async (address: string) => {
      const id = new URL(address).searchParams.get('url')!.split('@')[1]
      asked.push(id)
      return new Response('{}', { status: known.includes(id) ? 200 : status })
    })
    return asked
  }

  it('ceux qui manquent sont ajoutés, sauf si le site ne les connaît pas', async () => {
    tiktok(['mamamoo'])
    const { rows, summary } = await run(
      artist(
        { id: 'MAMAMOO', links: { spotify: 'https://open.spotify.com/artist/x' } },
        { sns: '{{Instagram|mamamoo_official}}{{TikTok|mamamoo}}{{Weverse|mamamoo}}' },
      ),
      artist({ id: 'Miyeon' }, { sns: '{{TikTok|m1yeon_zip}}' }),
    )
    expect(rows[0].links).toEqual({
      spotify: 'https://open.spotify.com/artist/x',
      instagram: 'https://www.instagram.com/mamamoo_official',
      tiktok: 'https://www.tiktok.com/@mamamoo',
      weverse: 'https://weverse.io/mamamoo',
    })
    expect(rows[1].links).toEqual({})
    expect(summary.accounts).toEqual(['MAMAMOO : instagram, tiktok, weverse'])
  })

  // « vcha » est devenu le compte d'un chat ; « daniel.k.official » est bien le sien.
  it('un désaccord : le nôtre reste, à moins d’une nouvelle agence ou d’un compte fermé', async () => {
    tiktok(['daniel.k.official', 'girlset'])
    const { rows } = await run(
      artist(
        { id: 'Kang Daniel', links: { tiktok: 'https://www.tiktok.com/@daniel.k.official' } },
        { sns: '{{TikTok|kangdaniel_konnect}}' },
      ),
      artist(
        { id: 'GIRLSET', links: { tiktok: 'https://www.tiktok.com/@vcha' } },
        { sns: '{{TikTok|girlset}}' },
      ),
      artist(
        {
          id: 'fromis_9',
          agency: 'Pledis Entertainment',
          links: { instagram: 'https://www.instagram.com/officialpledis/' },
        },
        { label: '[[ASND]]', sns: '{{Instagram|officialfromis_9}}' },
      ),
      artist(
        { id: 'Eric Nam', links: { instagram: 'https://www.instagram.com/ericnam/' } },
        { sns: '{{Instagram|realericnam}}' },
      ),
    )
    expect(rows.map(({ links }) => Object.values(links ?? {})[0])).toEqual([
      'https://www.tiktok.com/@daniel.k.official',
      'https://www.tiktok.com/@girlset',
      'https://www.instagram.com/officialfromis_9',
      'https://www.instagram.com/ericnam/',
    ])
  })

  it('le compte japonais laisse sa place, le compte personnel garde la sienne', async () => {
    tiktok([])
    const { rows, summary } = await run(
      artist(
        { id: 'TWICE', links: { instagram: 'https://www.instagram.com/jypetwice_japan/' } },
        { sns: "{{Instagram|twicetagram}}<br>'''JP:''' {{Instagram|jypetwice_japan}}" },
      ),
      artist(
        { id: 'IU', links: { instagram: 'https://www.instagram.com/dlwlrma/' } },
        { sns: '{{Instagram|iu_edamofficial}}{{sup|(Off.)}}{{Instagram|dlwlrma}}{{sup|(Per.)}}' },
      ),
      // Rien d'autre qu'un compte japonais : il ne se remplace pas lui-même chaque jour.
      artist(
        { id: 'aoen', links: { twitter: 'https://twitter.com/aoen_official' } },
        { sns: "'''JP:''' {{Twitter|aoen_official}}{{Twitter|aoen_member}}" },
      ),
    )
    expect(summary.accounts).toEqual(['TWICE : instagram'])
    expect(rows[0].links).toEqual({ instagram: 'https://www.instagram.com/twicetagram' })
  })

  it('un site qui ne répond jamais n’est demandé qu’une fois, et on croit le wiki', async () => {
    const asked = tiktok([], 403)
    const { rows } = await run(
      artist({ id: 'A' }, { sns: '{{TikTok|a}}' }),
      artist({ id: 'B' }, { sns: '{{TikTok|b}}' }),
    )
    expect(asked).toEqual(['a'])
    expect(rows.map(({ links }) => links)).toEqual([
      { tiktok: 'https://www.tiktok.com/@a' },
      { tiktok: 'https://www.tiktok.com/@b' },
    ])
  })

  // Quatre secondes par réponse, et le robot passait ses cinq minutes sur les derniers comptes.
  it('un site lent : une minute au plus, la suite attend le lendemain', async () => {
    vi.useFakeTimers()
    const asked = vi.fn(async () => {
      vi.advanceTimersByTime(4_000)
      return new Response('{}')
    })
    vi.stubGlobal('fetch', asked)
    const check = accountChecker()
    const answers = []
    for (let i = 0; i < 40; i++) answers.push(await check('tiktok', `https://tiktok.com/@a${i}`))
    vi.useRealTimers()
    expect(asked).toHaveBeenCalledTimes(15)
    expect(answers[14]).toBe('there')
    expect(answers[15]).toBe('later')
  })

  it('YouTube dit si la chaîne existe : celle de FIESTAR, sur le wiki, non', async () => {
    vi.stubEnv('YOUTUBE_API_KEY', 'clé')
    const channel = { id: 'UC1', contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }
    vi.stubGlobal('fetch', async (url: string) =>
      Response.json({ items: decodeURIComponent(url).includes('@UNB') ? [channel] : [] }),
    )
    const { rows } = await run(
      ...['FIESTAR', 'UNB'].map((id) => artist({ id }, { sns: `{{YouTube@|${id}}}` })),
    )
    vi.unstubAllEnvs()
    expect(rows.map(({ links }) => links)).toEqual([
      {},
      { youtube: 'https://www.youtube.com/@UNB' },
    ])
  })

  it('un site qui se lasse : la suite attend le lendemain', async () => {
    const asked = tiktok(['a'], 429)
    const { rows } = await run(
      ...['a', 'b', 'c'].map((id) => artist({ id }, { sns: `{{TikTok|${id}}}{{Weverse|${id}}}` })),
    )
    expect(asked).toEqual(['a', 'b'])
    expect(rows.map(({ links }) => Object.keys(links ?? {}))).toEqual([
      ['tiktok', 'weverse'],
      ['weverse'],
      ['weverse'],
    ])
  })
})
