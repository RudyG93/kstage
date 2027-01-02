import { describe, expect, it } from 'vitest'
import { artistOf, isSameRelease, singerOf } from './listen'

// Les sorties de 2026, telles que la base les nomme.
const at = (name: string, title: string, artist_slug: string | null = null) =>
  artistOf({ type: 'release', title, singers: null, groups: { name, artist_slug } })

describe('qui chante', () => {
  it.each([
    ['Red Velvet', 'WENDY 4th Mini Album – Gleam Hour (2026)', 'WENDY (Red Velvet)'],
    ['ITZY', 'CHAERYEONG (ITZY) Solo Debut Album – Lovesick (2026)', 'CHAERYEONG (ITZY)'],
    ['Seventeen', 'JUN (SEVENTEEN) China 1st EP – 9 (2026)', 'JUN (Seventeen)'],
    ['EXO', 'D.O. (EXO) Single – Darling (2026)', 'D.O. (EXO)'],
  ])('le solo d’un membre de %s', (group, title, shown) => {
    expect(at(group, title)).toBe(shown)
  })

  it.each([
    ['EXO', 'EXO-KASE – Waking Up The City', 'EXO-KASE'],
    ['EXO', 'EXO-KASE 1st Mini Album – Waking Up The City (2026)', 'EXO-KASE'],
    ['ZEROBASEONE', 'ZEROBASEONE EMP – Woofer', 'ZEROBASEONE EMP'],
    ['Red Velvet', 'Red Velvet - Irene & Seulgi – Cheetah', 'Red Velvet - Irene & Seulgi'],
    ['SEVENTEEN', 'BSS – Teleparty', 'BSS (SEVENTEEN)'],
  ])('une sous-unité de %s : « %s »', (group, title, shown) => {
    expect(at(group, title)).toBe(shown)
    expect(singerOf(title, { name: group, artist_slug: null })?.isMember).toBe(true)
  })

  it('ce qui décrit le disque n’est pas un nom', () => {
    expect(at('RIIZE', 'RIIZE The 2nd Mini Album – II (2026)')).toBe('RIIZE')
    expect(at('BOYNEXTDOOR', 'BOYNEXTDOOR JP Digital Single – Boom Boom Boom (2026)')).toBe(
      'BOYNEXTDOOR',
    )
    expect(at('EXO', 'EXO – The 8th Album “REVERXE”')).toBe('EXO')
  })

  it('une collaboration nomme tout le monde', () => {
    const iconic = 'LE SSERAFIM x ILLIT x KATSEYE Single – ICONIC BY MISTAKE (2026)'
    expect(at('ILLIT', iconic)).toBe('LE SSERAFIM x ILLIT x KATSEYE')
  })

  it('le groupe, ou le soliste sur sa propre page, garde son nom', () => {
    expect(at('TXT', 'TXT 9th Mini Album – PERFECT STORM (2026)')).toBe('TXT')
    expect(at('WayV', 'Vision Wings')).toBe('WayV')
    const summer = 'JEONG EUNJI (Apink) 5th Mini Album – Summer, I (2026)'
    expect(at('Eunji', summer, 'eunji')).toBe('Eunji')
    expect(singerOf(summer, { name: 'Apink', artist_slug: null })?.isMember).toBe(true)
  })
})

describe('un clip et une sortie, le même jour', () => {
  const same = (group: string, clip: string, release: string) =>
    isSameRelease(
      { title: clip, start_at: '2026-09-22T09:00:00Z' },
      { title: release, start_at: '2026-09-21T09:00:00Z' },
      { name: group, artist_slug: null },
    )
  const bailey = 'BAILEY (ALLDAY PROJECT) Single – CAN’T KILL ME (2026)'

  it('le solo d’un membre ne prend que son clip', () => {
    expect(same('ALLDAY PROJECT', 'ALLDAY PROJECT - ‘DO IT LIKE THIS’ M/V', bailey)).toBe(false)
    expect(same('Red Velvet', "WENDY 웬디 'Sunkiss' MV", 'WENDY 2nd Mini Album – X (2026)')).toBe(
      true,
    )
    // « DO » est aussi un mot : D.O. s'écrit avec ses points.
    expect(same('EXO', "EXO 'Do It Right' MV", 'D.O. (EXO) Single – Darling (2026)')).toBe(false)
  })
  it('le groupe prend le sien, quel que soit son titre', () => {
    expect(same('TXT', "TXT 'Angel Bite' MV", 'TXT 9th Mini Album – PERFECT STORM (2026)')).toBe(
      true,
    )
  })
})
