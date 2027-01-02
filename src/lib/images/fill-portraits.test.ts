import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ServiceClient } from '@/lib/supabase/service'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { fillPortraits, planPortraits, portraitsBroken } from './fill-portraits'
import type { RosterMember } from './portraits'

vi.mock('@/lib/images/optimize', () => ({ optimizeImageBuffer: async () => Buffer.from('photo') }))
vi.mock('@/lib/images/upload', () => ({ uploadVerified: async () => ({ ok: true }) }))

// Réponses réelles de Wikidata et de Commons, relevées le 2026-12-24 puis réduites.
const wikidata = (
  rows: [key: string, person: string, names: string, born: string, file: string][],
) => ({
  results: {
    bindings: rows.map(([key, person, names, born, file]) => ({
      key: { value: key },
      person: { value: `http://www.wikidata.org/entity/${person}` },
      names: { value: names },
      birthday: { value: `${born}T00:00:00Z` },
      image: {
        value: `http://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}`,
      },
    })),
  },
})
const page = (pageid: number, file: string, taken: string, license = 'cc-by-3.0') => ({
  pageid,
  title: `File:${file}`,
  imageinfo: [
    {
      thumburl: `https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9e/${pageid}/960px-photo.jpg`,
      descriptionurl: `https://commons.wikimedia.org/wiki/File:${pageid}`,
      extmetadata: {
        Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:TV10" title="TV10">TV10</a>' },
        License: { value: license },
        LicenseShortName: { value: 'CC BY 3.0' },
        LicenseUrl: { value: 'https://creativecommons.org/licenses/by/3.0' },
        DateTimeOriginal: { value: taken },
      },
    },
  ],
})

const NCT = '7f4ignuCJhLXfZ9giKT7rH'
const spotify = (id: string) => ({ spotify: `https://open.spotify.com/artist/${id}` })
const GROUP_SHOT =
  'https://static.wikia.nocookie.net/kpop/images/a/ad/NCT_127_group_concept_photo_1.png/revision/latest'

let id = 0
const member = (stage_name: string, over: Partial<RosterMember> = {}): RosterMember => ({
  id: String(++id),
  group_id: 'nct127',
  stage_name,
  real_name: null,
  birthday: null,
  canonical_id: null,
  photo_url: 'https://x/groupe.webp',
  photo_source_key: GROUP_SHOT,
  photo_credit: null,
  groups: { slug: 'nct127', name: 'NCT 127', links: spotify(NCT) },
  ...over,
})

function serve(sparql: unknown, pages: unknown[]) {
  const fetched = vi.fn(async (url: string) =>
    Response.json(url.includes('/sparql') ? sparql : { query: { pages } }),
  )
  vi.stubGlobal('fetch', fetched)
  return fetched
}
afterEach(() => vi.unstubAllGlobals())

it('portraitsBroken : une photo récalcitrante n’est pas une panne', () => {
  const run = { missing: 9, copied: 0, found: 0, cleared: 0, failures: 1, firstError: null }
  expect(portraitsBroken(run)).toBe(false)
  expect(portraitsBroken({ ...run, failures: 5 })).toBe(true)
  expect(portraitsBroken({ ...run, failures: 5, found: 40 })).toBe(false)
})

describe('planPortraits', () => {
  it('donne la photo libre la plus récente, avec son auteur et sa licence', async () => {
    serve(
      wikidata([
        [NCT, 'Q1', 'Mark Lee', '1999-08-02', 'Mark 2018.png'],
        [NCT, 'Q1', 'Mark Lee', '1999-08-02', 'Mark 2023.jpg'],
      ]),
      [page(18, 'Mark 2018.png', '2018-10-12'), page(23, 'Mark 2023.jpg', '2023-10-06')],
    )
    const { downloads, clears } = await planPortraits([member('Mark', { birthday: '1999-08-02' })])
    expect(clears).toEqual([])
    expect(downloads[0].file).toMatchObject({
      pageId: 23,
      credit: {
        author: 'TV10',
        license: 'CC BY 3.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/3.0',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:23',
      },
    })
  })

  it('un nom de famille commun ne suffit pas', async () => {
    serve(wikidata([[NCT, 'Q1', 'Lee Tae-yong|Taeyong', '1995-07-01', 'Taeyong.jpg']]), [
      page(1, 'Taeyong.jpg', '2023'),
    ])
    const { downloads, clears } = await planPortraits([
      member('Haechan', { real_name: 'Lee Donghyuck' }),
    ])
    expect(downloads).toEqual([])
    expect(clears.map((m) => m.stage_name)).toEqual(['Haechan'])
  })

  it('ne prend pas la photo d’un homonyme d’un autre groupe', async () => {
    const other = '3KonOYiLsU53m4yT7gNotP'
    serve(wikidata([[other, 'Q2', 'Kim Do-young|Doyoung', '2003-12-04', 'D.jpg']]), [
      page(2, 'D.jpg', '2023'),
    ])
    const { downloads } = await planPortraits([
      member('Doyoung'),
      member('Junkyu', {
        group_id: 't',
        groups: { slug: 'treasure', name: 'TREASURE', links: spotify(other) },
      }),
    ])
    expect(downloads).toEqual([])
  })

  it('ignore un fichier sans licence libre', async () => {
    serve(wikidata([[NCT, 'Q1', 'Mark Lee', '1999-08-02', 'M.jpg']]), [
      page(3, 'M.jpg', '2023', 'fair-use'),
    ])
    expect((await planPortraits([member('Mark')])).downloads).toEqual([])
  })

  it('reprend d’abord la photo que la même personne a déjà ailleurs', async () => {
    serve(wikidata([]), [])
    const solo = member('Doyoung', {
      group_id: 'solo',
      photo_url: 'https://x/doyoung.webp',
      photo_source_key:
        'https://static.wikia.nocookie.net/kpop/images/d/d9/Doyoung_Promise.png/revision/latest',
    })
    const { copies } = await planPortraits([solo, member('Doyoung', { canonical_id: solo.id })])
    expect(copies.map((copy) => copy.from)).toEqual([solo])
  })

  // Le 2026-12-28 : « HTTP 414 », adresse trop longue, et aucun portrait cherché.
  it('l’adresse ne grandit pas avec le nombre d’artistes', async () => {
    const keys = Array.from({ length: 300 }, (_, i) => String(i).padStart(22, 'x'))
    const rows = keys.map((key, i): [string, string, string, string, string] => [
      key,
      `Q${i}`,
      `Artiste ${i}`,
      '2000-01-01',
      `${'가'.repeat(40)} ${i}.jpg`,
    ])
    const fetched = serve(wikidata(rows), [])
    await planPortraits(
      keys.map((key, i) =>
        member(`Artiste ${i}`, {
          group_id: key,
          groups: { slug: key, name: key, links: spotify(key) },
        }),
      ),
    )
    expect(fetched.mock.calls.length).toBe(7)
    for (const [url] of fetched.mock.calls) expect(url.length).toBeLessThan(200)
  })

  it('si Wikidata ne répond pas, rien n’est effacé', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 503 }))
    await expect(planPortraits([member('Mark')])).rejects.toThrow('HTTP 503')
  })
})

describe('fillPortraits', () => {
  const people = ['Taeyong', 'Jaehyun', 'Haechan', 'Mark', 'Doyoung', 'Yuta', 'Johnny']
  const run = async (budgetMs?: number, status = 200) => {
    const members = people.map((name) => member(name, { photo_url: null, photo_source_key: null }))
    const db = {
      ...fakeDb({ members: members as never }),
      storage: {
        from: () => ({ getPublicUrl: (path: string) => ({ data: { publicUrl: `x/${path}` } }) }),
      },
    } as unknown as ServiceClient
    const answer = serve(
      wikidata(people.map((name, i) => [NCT, `Q${i}`, name, '2000-01-01', `${name}.jpg`])),
      people.map((name, i) => page(i + 1, `${name}.jpg`, '2023')),
    )
    let open = 0
    let most = 0
    const image = vi.fn(async () => {
      most = Math.max(most, ++open)
      await new Promise((resolve) => setTimeout(resolve, 5))
      open--
      return new Response('octets', { status, headers: { 'content-type': 'image/jpeg' } })
    })
    vi.stubGlobal('fetch', (url: string) => (/\.jpg$/.test(url) ? image() : answer(url)))
    return { summary: await fillPortraits(db, { budgetMs }), members, most: () => most, image }
  }

  it('télécharge tout ce qui manque, deux photos à la fois', async () => {
    const { summary, members, most } = await run()
    expect(summary).toMatchObject({ missing: 7, found: 7, failures: 0 })
    expect(members.map(({ photo_url }) => photo_url)).toEqual(
      people.map((_, i) => `x/commons-${i + 1}.webp`),
    )
    expect(most()).toBe(2)
  })

  it('s’arrête quand Wikimedia refuse, au lieu d’user toute la liste', async () => {
    vi.useFakeTimers()
    const passage = run(undefined, 429)
    await vi.runAllTimersAsync()
    vi.useRealTimers()
    const { summary, image } = await passage
    expect(summary).toMatchObject({ missing: 7, found: 0, failures: 2 })
    // Trois essais chacune.
    expect(image).toHaveBeenCalledTimes(6)
  })

  it('s’arrête quand son temps est passé', async () => {
    expect((await run(-1)).summary).toMatchObject({ missing: 7, found: 0, failures: 0 })
  })
})
