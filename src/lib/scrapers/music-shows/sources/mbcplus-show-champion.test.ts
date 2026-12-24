import { describe, expect, it } from 'vitest'
import { parseBoard, parsePost } from './mbcplus-show-champion'

// Extraits RÉELS de m.mbcplus.com, relevés le 2026-12-24.
const BOARD = `
<li class="swiper-slide"><a href="#" onclick="javascript:fnGetForm('220','001005', 0); return false;" class="active">공지게시판</a></li>
<a href="#" onclick="javascript:fnGetForm('220','001005', '191564'); return false;"> <p class="tit is-aline">[공지] &lt;쇼챔피언&gt; 차트 산정 방식 안내</p> </a>
<a href="#" onclick="javascript:fnGetForm('220','001005', '191799'); return false;"> <p class="tit is-aline">쇼챔피언 622회(1209) 하이라이트 방송</p> </a>
<a href="#" onclick="javascript:fnGetForm('220','001005', '191793'); return false;"> <p class="tit is-aline">쇼챔피언 621회(1202) 생방송 출연진</p> </a>`

const line = (text: string) =>
  `<p style="text-align: center;" align="center"><span style="font-size: 9pt;">${text}</span></p>`
const post = (...lines: string[]) => `
<div class="top-box"><p class="tit">쇼챔피언 621회(1202) 생방송 출연진</p></div>
<div class="con-box"><p></p><div align="center"><img src="/upload/a.png" title="1111.png"></div>
${lines.map(line).join('<p><br></p>')}</div>
<a href="#">목록보기</a><p>회사소개 광고/제휴문의</p>`

describe('parseBoard', () => {
  it('lit les épisodes, reconnaît les best of, ignore les avis', () => {
    expect(parseBoard(BOARD)).toEqual([
      { id: '191799', episodeNumber: 622, isBestOf: true },
      { id: '191793', episodeNumber: 621, isBestOf: false },
    ])
  })
})

describe('parsePost', () => {
  it('têtes d’affiche entre guillemets, puis la liste', () => {
    const parsed = parsePost(
      post(
        '날짜 : 2026년 12월 2일 (수)',
        '장소 : 일산 MBC 드림센터',
        '생방송 시작 : 17:00 PM',
        '* 생방송 방청객은 오후 4시까지 도착 후 대기 부탁드립니다 *',
        `이번 주 쇼챔피언은 NOWZ (나우즈)의 "윤", "진혁"님이 스페셜 MC로 함께합니다`,
        `진정한 왕의 귀환 <b><span>'앰퍼샌드원 (AMPERS&amp;ONE)'</span></b>`,
        `한 편의 아름다운 동화<b> 'Lacuna (라쿠나)'</b>`,
        '&amp;출\u200B연진&amp;',
        'neu(노이 ノイ) / KEYVITUP / 나빌레라(NAVILLERA)&nbsp;',
        '빅오션 (Big Ocean) / 현식(XODIAC)\u200B',
      ),
    )
    expect(parsed).toEqual({
      startAtIso: '2026-12-02T08:00:00.000Z',
      artistsRaw: [
        '앰퍼샌드원 (AMPERS&ONE)',
        'Lacuna (라쿠나)',
        'neu(노이 ノイ)',
        'KEYVITUP',
        '나빌레라(NAVILLERA)',
        '빅오션 (Big Ocean)',
        '현식(XODIAC)',
      ],
    })
  })

  it('sans date, on ne devine pas', () => {
    expect(parsePost(post('공지사항'))).toBeNull()
  })
})
