import { describe, it, expect } from 'vitest'
import { episodeHref, eventHref, isExternalHref } from './href'

const base = {
  slug: null as string | null,
  stage_url: null as string | null,
  groups: { slug: 'aespa' },
}

describe('eventHref', () => {
  it('MV with a slug → internal MV page', () => {
    expect(eventHref({ ...base, type: 'mv', slug: 'aespa-whiplash-mv' })).toBe(
      '/mv/aespa-whiplash-mv',
    )
  })

  it('une sortie mène à sa page, et à celle du groupe tant qu’elle n’a pas d’adresse', () => {
    const stage_url = 'https://www.youtube.com/watch?v=abc'
    expect(eventHref({ ...base, type: 'release', slug: 'aespa-lemonade', stage_url })).toBe(
      '/comeback/aespa-lemonade',
    )
    expect(eventHref({ ...base, type: 'release', stage_url })).toBe('/groups/aespa')
  })

  it('anniversary → group page', () => {
    expect(eventHref({ ...base, type: 'anniversary' })).toBe('/groups/aespa')
  })

  // /groups/<slug> d'un SOLISTE répond 307 vers /artists/<artist_slug> : un
  // lien interne doit désigner la page finale, pas la redirection (0068).
  it('groupe solo → page ARTISTE directement, pas la redirection', () => {
    const solo = { slug: 'ph1', artist_slug: 'ph1-ph-1' }
    expect(eventHref({ ...base, type: 'release', groups: solo })).toBe('/artists/ph1-ph-1')
    expect(eventHref({ ...base, type: 'anniversary', groups: solo })).toBe('/artists/ph1-ph-1')
  })

  it('un groupe non solo garde sa page groupe (artist_slug null)', () => {
    expect(
      eventHref({
        ...base,
        type: 'release',
        groups: { slug: 'aespa', artist_slug: null },
      }),
    ).toBe('/groups/aespa')
  })

  it("un MV de soliste reste sur sa page MV — artist_slug n'écrase rien", () => {
    expect(
      eventHref({
        ...base,
        type: 'mv',
        slug: 'ph1-nerdy',
        groups: { slug: 'ph1', artist_slug: 'ph1-ph-1' },
      }),
    ).toBe('/mv/ph1-nerdy')
  })

  it('music_show connu → page ÉPISODE interne, stage_url ou pas', () => {
    // 06:25Z le 19/07 = 15:25 KST le 19/07 → jour KST 2026-07-19.
    expect(
      eventHref({
        ...base,
        type: 'music_show',
        title: 'Inkigayo',
        start_at: '2026-07-19T06:25:00Z',
        stage_url: 'https://www.youtube.com/watch?v=abc',
      }),
    ).toBe('/show/inkigayo/2026-07-19')
  })

  it('music_show inconnu du descripteur avec stage_url YouTube → repli YouTube', () => {
    const url = 'https://www.youtube.com/watch?v=abc'
    expect(
      eventHref({ ...base, type: 'music_show', title: 'Some Special Show', stage_url: url }),
    ).toBe(url)
  })

  it('music_show inconnu sans stage_url → group page', () => {
    expect(eventHref({ ...base, type: 'music_show', title: 'Some Special Show' })).toBe(
      '/groups/aespa',
    )
  })

  it('music_show inconnu avec un stage_url non-YouTube (bad data) → group page', () => {
    expect(
      eventHref({
        ...base,
        type: 'music_show',
        title: 'Some Special Show',
        stage_url: 'https://example.com/clip',
      }),
    ).toBe('/groups/aespa')
  })

  it('falls back to /groups/ when no group slug', () => {
    expect(eventHref({ type: 'release', slug: null, stage_url: null, groups: null })).toBe(
      '/groups/',
    )
  })
})

describe('episodeHref', () => {
  it('titre connu + start_at → /show/[id]/[jour KST]', () => {
    // 15:30Z = 00:30 KST le LENDEMAIN — le jour de l'épisode est le jour KST.
    expect(episodeHref({ title: 'Music Bank', start_at: '2026-07-17T15:30:00Z' })).toBe(
      '/show/music-bank/2026-07-18',
    )
  })

  it('titre inconnu ou start_at manquant → null', () => {
    expect(episodeHref({ title: 'Mystery Show', start_at: '2026-07-17T08:00:00Z' })).toBeNull()
    expect(episodeHref({ title: 'Inkigayo', start_at: null })).toBeNull()
  })
})

describe('isExternalHref', () => {
  it('http(s) is external', () => {
    expect(isExternalHref('https://youtube.com')).toBe(true)
    expect(isExternalHref('/mv/x')).toBe(false)
  })
})
