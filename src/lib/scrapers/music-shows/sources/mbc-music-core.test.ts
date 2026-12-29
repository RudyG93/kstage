import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { fetchMbcMusicCore, parseMbcMusicCore } from './mbc-music-core'

const __dirname = dirname(fileURLToPath(import.meta.url))
const FIXTURE = readFileSync(
  join(__dirname, '__fixtures__', 'mbc-music-core-2026-05-29.txt'),
  'utf8',
)

describe('parseMbcMusicCore (fixture 2026-05-29)', () => {
  const parsed = parseMbcMusicCore(FIXTURE)

  it('renvoie un résultat non-null', () => {
    expect(parsed).not.toBeNull()
  })

  it("extrait l'épisode 948 et la date 2026-05-30", () => {
    expect(parsed?.episodeNumber).toBe(948)
    expect(parsed?.broadcastDate).toEqual({ year: 2026, month: 5, day: 30 })
  })

  it('extrait au moins 18 artistes', () => {
    expect((parsed?.artistsRaw.length ?? 0) >= 18).toBe(true)
  })

  it('contient aespa, ITZY, LE SSERAFIM, ZEROBASEONE', () => {
    expect(parsed?.artistsRaw).toContain('aespa')
    expect(parsed?.artistsRaw).toContain('ITZY')
    expect(parsed?.artistsRaw).toContain('LE SSERAFIM')
    expect(parsed?.artistsRaw).toContain('ZEROBASEONE')
  })

  it('inclut les noms coréens (하지원, 윤산하)', () => {
    expect(parsed?.artistsRaw).toContain('하지원')
  })
})

describe('parseMbcMusicCore — input vide', () => {
  it('renvoie null sur markdown vide', () => {
    expect(parseMbcMusicCore('')).toBeNull()
  })
})

describe('fetchMbcMusicCore pendant la pause de fin d’année', () => {
  afterEach(() => vi.unstubAllGlobals())
  const serve = (page: string) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(page)),
    )
  // La page du 19 décembre 2026, encore en ligne dix jours plus tard.
  const page = (date: string) =>
    `${date}\n\n**_태민(TAEMIN) . EXO . BESTie(베스티) . NCT 127 . aespa . IVE . CORTIS ._**\n\n이번 주 <쇼! 음악중심>은\n\n'하이라이트 특집 방송'으로 진행됩니다!`

  it('sans date, rien : surtout pas samedi prochain', async () => {
    serve(page('조회수 0'))
    await expect(fetchMbcMusicCore()).rejects.toThrow('sans date')
  })

  it('avec sa date, elle garde la sienne, et c’est un « best of »', async () => {
    // Écrite ainsi par Jina depuis le 29 décembre 2026.
    serve(page('\\[975회\\]2026-12-19 조회수 0'))
    const [lineup] = await fetchMbcMusicCore()
    expect(lineup.startAtIso).toBe('2026-12-19T06:15:00.000Z')
    expect(lineup.isHighlight).toBe(true)
  })

  it('une semaine ordinaire n’est pas un « best of »', async () => {
    serve(FIXTURE)
    const [lineup] = await fetchMbcMusicCore()
    expect(lineup.isHighlight).toBe(false)
  })
})
