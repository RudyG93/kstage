import { describe, expect, it } from 'vitest'
import { birthNameOf, deservesPage, instagramOf, namesOf, soloCareer } from './solo-career'

// De vraies pages, relevées le 2026-12-30 et raccourcies.
const NAYEON = `{{Infobox person
| name        = Nayeon
| agency      = [[JYP Entertainment]]
| sns         = {{Instagram|nayeonyny}}{{YouTube@|IM_NAYEON_0922}}
}}
'''Nayeon''' (Korean: 나연; Japanese: ナヨン) is a South Korean singer-songwriter.

==Discography==
===Korean===
{{Col-begin}}
====Studio albums====
* ''[[Na-stier]]'' (2027)
====Mini albums====
* ''[[Im Nayeon]]'' (2022)
* ''[[Na]]'' (2024)
====Remix albums====
* ''[[ABCD]]'' (2024)
====Single albums====
* "[[Na-sty]]" (2026)
====Features====
* [[Wonstein]] - "Love Me or Leave Me" (2022)
====Participation releases====
* [[TWICE]] - ''[[Formula of Love: O+T=Heart]]'' (2021)
===Japanese===
====Digital singles====
* "[[Kimagure Romantic]]" (2025)

==Filmography==
===Singles===
* ''Weekly Idol'' (2028)`

describe('la carrière en solo d’un membre', () => {
  it('compte ses disques, pas ceux où il est invité', () => {
    expect(soloCareer(NAYEON)).toEqual({ discs: 4, singles: 1, lastYear: 2027 })
    expect(soloCareer("'''Momo''' is a singer.")).toEqual({ discs: 0, singles: 0, lastYear: 0 })
  })

  it('un disque ou trois singles valent une page', () => {
    const career = (discs: number, singles: number, lastYear = 2026) => ({
      discs,
      singles,
      lastYear,
    })
    expect(deservesPage(career(1, 0, 2018), true, 2026)).toBe(true)
    expect(deservesPage(career(0, 3), true, 2026)).toBe(true)
    // « back to life » de Han : un seul single, il reste chez Stray Kids.
    expect(deservesPage(career(0, 1), true, 2026)).toBe(false)
    // Un groupe que le robot a trouvé seul : il faut un disque récent.
    expect(deservesPage(career(1, 0, 2018), false, 2026)).toBe(false)
    expect(deservesPage(career(0, 11), false, 2026)).toBe(false)
    expect(deservesPage(career(1, 0, 2024), false, 2026)).toBe(true)
  })

  // KOPIS ne donne que ce nom-là : « 이지은 » pour IU.
  it.each([
    ['Lee Ji-eun (이지은)', 'Lee Ji-eun'],
    ['Jun So-mi (전소미) {{small|(Korean)}}', 'Jun So-mi'],
    ['Lù Hán (鹿晗)', 'Lù Hán'],
    ['Lee Ye–dam (이예담)', 'Lee Ye-dam'],
    // Un nom par pays : le premier, et lui seul.
    ['Stephanie Young Hwang<br/>Hwang Mi-young (황미영)', 'Stephanie Young Hwang'],
    ['Chris Han {{small|(English)}}<br>Han Jong-myung (한종명) {{small|(Korean)}}', 'Chris Han'],
    ['Danielle June Marsh {{small|(English)}}<br>마쉬다니엘', 'Danielle June Marsh'],
    ['<!--{{Birth date and age|?|?|?}}-->', null],
    ['', null],
  ])('son nom de naissance : « %s »', (field, name) => {
    expect(birthNameOf(`{{Infobox person\n| name = X\n| birth_name = ${field}\n}}`)).toBe(name)
  })

  it('connaît tous ses noms, celui de sa page d’abord', () => {
    const page = (name: string, sentence: string) =>
      `{{Infobox person\n| name = ${name}\n}}\n${sentence}`
    expect(namesOf('Nayeon (TWICE)', NAYEON)).toEqual(['Nayeon', '나연'])
    expect(
      namesOf('Jung Kook', page('Jung Kook', "'''Jung Kook''' (정국) is a South Korean singer.")),
    ).toEqual(['Jung Kook', '정국'])
    expect(
      namesOf(
        'Evan (born 2001)',
        page('Evan', "'''Evan''' (에반), formerly known as '''Heeseung''', is a singer."),
      ),
    ).toEqual(['Evan', '에반'])
    // Son ancien nom est celui d'une autre chanteuse.
    const lu = "'''Lu Yuting''' (우정; also as '''Wujong'''), formerly known as '''Jessica''', is a"
    expect(namesOf('Lu Yuting', page('Lu Yuting', lu))).toEqual(['Lu Yuting', 'Wujong', '우정'])
    expect(namesOf('V (BTS)', page('V', "'''V''' (뷔) is a singer."))).toEqual(['V'])
  })

  it('lit son compte Instagram', () => {
    expect(instagramOf(NAYEON)).toBe('https://www.instagram.com/nayeonyny')
    expect(instagramOf("'''Momo'''")).toBeNull()
  })
})
