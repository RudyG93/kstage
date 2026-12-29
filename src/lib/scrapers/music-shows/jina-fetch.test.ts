import { describe, expect, it } from 'vitest'
import { unescapeMarkdown } from './jina-fetch'
import { parseKbsMusicBank } from './sources/kbs-music-bank'
import { parseBoardLatestPost } from './sources/sbs-board'

describe('unescapeMarkdown', () => {
  it('rend le texte de la page', () => {
    expect(
      unescapeMarkdown('\\[975회\\]2026-12-19 R\\&B &lt;쇼! 음악중심&gt; AMPERS&amp;ONE'),
    ).toBe('[975회]2026-12-19 R\\&B <쇼! 음악중심> AMPERS&ONE')
  })

  it('Music Bank et Inkigayo se relisent comme avant', () => {
    const bank = '&lt;&lt;뮤직뱅크 1월 8일 출연자&gt;&gt;ONF, ILLIT, ENHYPEN'
    expect(parseKbsMusicBank(bank)).toBeNull()
    expect(parseKbsMusicBank(unescapeMarkdown(bank))?.monthDay).toBe('1/8')

    const board =
      '| 1341 | [\\[1341회\\] 1월 10일 인기가요 출연진](https://programs.sbs.co.kr/x) | 관리자 | 27-01-08 | 1 | 0 |'
    expect(parseBoardLatestPost(unescapeMarkdown(board))?.monthDay).toEqual({ month: 1, day: 10 })
  })
})
