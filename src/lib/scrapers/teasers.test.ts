import { describe, expect, it } from 'vitest'
import { announcedRelease, parseTeaser, teasedTitle, type TeaserGroup } from './teasers'

const group = (name: string, over: Partial<TeaserGroup> = {}): TeaserGroup => ({
  slug: name.toLowerCase(),
  name,
  aliases: [],
  members: [],
  ...over,
})
const video = (title: string, description = '', publishedAt = '2026-11-05T15:00:00Z') => ({
  videoId: 'abcdefghijk',
  title,
  description,
  publishedAt,
  thumbnailUrl: null,
})

// Titres et lignes de date relevés sur les chaînes officielles le 2026-12-24.
describe('teasedTitle', () => {
  it.each([
    ["XLOV 'Hush' MV TEASER", 'XLOV', 'Hush'],
    ['XLOV [i=!] HIGHLIGHT MEDLEY', 'XLOV', 'i=!'],
    ['ATEEZ(에이티즈) - GOLDEN HOUR : Part.6 Preview', 'ATEEZ', 'GOLDEN HOUR : Part 6'],
    ['온앤오프(ONF) 10TH MINI ALBUM 【NOCTURNE】 TRAILER', 'ONF', 'NOCTURNE'],
    ['LISA - Tarantino (MV Teaser)', 'LISA', 'Tarantino'],
    ['엔플라잉 (N.Flying) ‘잔불 (Still)’ MV TEASER 2', 'N.Flying', 'Still'],
    ['ZEROBASEONE EMP Digital Single 「 𝗢𝗙𝗙 𝘀𝗰𝗿𝗶𝗽𝘁 」 Album Sampler', 'ZEROBASEONE', 'OFF script'],
  ])('%s', (title, name, expected) => {
    expect(teasedTitle(title, group(name))).toBe(expected)
  })

  it('reconnaît le groupe par son autre nom', () => {
    const txt = group('TOMORROW X TOGETHER', { aliases: ['TXT'] })
    expect(teasedTitle('TXT (투모로우바이투게더) PERFECT STORM Preview', txt)).toBe('PERFECT STORM')
  })

  it('nomme le membre quand la sortie est la sienne', () => {
    const omg = group('OH MY GIRL', {
      members: [{ id: '1', stage_name: 'Hyojung', canonical_id: null }],
    })
    expect(teasedTitle('HYOJUNG (OH MY GIRL) [Lost&Found] Highlight Medley', omg)).toBe(
      'Hyojung – Lost&Found',
    )
  })

  it('ne devine pas un nom absent', () => {
    expect(teasedTitle('IVE Official Teaser', group('IVE'))).toBeNull()
  })
})

describe('announcedRelease', () => {
  const at = (text: string, publishedAt = '2026-11-05T15:00:00Z') =>
    announcedRelease(text, publishedAt)

  it.each([
    ['2026.11.09 MON 6PM (KST) | 4AM (ET)', '2026-11-09T09:00:00.000Z'],
    ['💿 2026. 11. 13 2PM ALBUM RELEASE', '2026-11-13T05:00:00.000Z'],
    ['M/V & Digital Release：2026.12.02 Wed 0AM(JST)', '2026-12-01T15:00:00.000Z'],
    ['2026.11.10 18:00 (KST)', '2026-11-10T09:00:00.000Z'],
    ['2026.11.20 FRI 2PM KST/0AM ET', '2026-11-20T05:00:00.000Z'],
    ['make way. M/V drops 11/25 2AM KST🚗💨', '2026-11-24T17:00:00.000Z'],
    ['11.23.2026 12AM ET.', '2026-11-23T05:00:00.000Z'],
    ['11월 16일 오후 6시 발매', '2026-11-16T09:00:00.000Z'],
    ['Out November 16, 2026 at 6PM KST', '2026-11-16T09:00:00.000Z'],
  ])('%s', (text, startAt) => {
    expect(at(text)).toEqual({ startAt, hasTime: true })
  })

  it('garde le jour quand l’heure manque', () => {
    expect(at('“ORIGAMI” OUT 11/20\n🪽00:00 LOCAL TIME')).toEqual({
      startAt: '2026-11-19T15:00:00.000Z',
      hasTime: false,
    })
  })

  it('prend la première date écrite, celle de la vidéo', () => {
    const text = '2026.11.09 18:00 (KST)\nDigital Single\n2026.11.20 18:00 (KST)'
    expect(at(text)?.startAt).toBe('2026-11-09T09:00:00.000Z')
  })

  it('passe à l’année suivante quand le teaser est de décembre', () => {
    expect(at('Release: January 18, 6PM KST', '2026-12-28T15:00:00Z')?.startAt).toBe(
      '2027-01-18T09:00:00.000Z',
    )
  })

  it.each([
    ['une précommande', 'PRE-ORDER: 2026.11.19 (KST)'],
    ['une date passée', '2026.10.15 6PM (KST)'],
    ['une date trop lointaine', '2027.08.01 6PM (KST)'],
    ['un mois sans jour', 'Pre-release of the 2nd EP Coming Feb 2027'],
    ['un nombre quelconque', '01. Rascals 02. Diamonds 5/5'],
  ])('ignore %s', (_, text) => {
    expect(at(text)).toBeNull()
  })
})

describe('parseTeaser', () => {
  it('lit un teaser daté', () => {
    const keyvitup = group('KEYVITUP')
    expect(
      parseTeaser(
        video(
          "KEYVITUP(키빗업) 'NAGARI' MV TEASER 2",
          "KEYVITUP(키빗업) 2ND EP ALBUM 'NA-GARI' 2026. 11. 09 6PM (KST)",
        ),
        keyvitup,
      ),
    ).toMatchObject({
      groupSlug: 'keyvitup',
      title: 'NAGARI',
      release: { startAt: '2026-11-09T09:00:00.000Z', hasTime: true },
    })
  })

  it.each([
    ["TWS (투어스) 2027 SEASON'S GREETINGS Highlight Teaser", 'TWS'],
    ['멈췄던 레벨업 시계가 움직이기 시작했다⏰ | ❮레벨업 프로젝트 시즌6❯ TEASER', 'Red Velvet'],
    ["TOMORROW X TOGETHER WORLD TOUR 'STEAL THE WIND' Official Trailer", 'TOMORROW X TOGETHER'],
    ["ONF 'Bad Dream' Dance Practice Behind", 'ONF'],
    ["MONSTA X 'MAGIC' MV Teaser", 'IVE'],
    ["AEN 'X to Z' ALIVE Teaser", 'IVE'],
  ])('écarte « %s »', (title, name) => {
    expect(parseTeaser(video(title, '2026.11.14 8PM (KST)'), group(name))).toBeNull()
  })
})
