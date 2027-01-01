// Les graphies d'un même nom, d'une source à l'autre.

/** « Ni-Ki », « NI-KI » et « niki » : la même suite de lettres. */
export const compact = (text: string) =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

/** Seul, un nom de famille ne désigne personne : la moitié d'un groupe s'appelle Kim ou Lee. */
const FAMILY_NAMES = new Set(
  (
    'kim lee yi park bak choi choe jung jeong chung kang cho jo yoon yun jang lim im rim han oh seo ' +
    'shin sin kwon hwang ahn an song ryu yoo yu hong jeon jun ko go moon mun son bae baek heo hur nam ' +
    'noh roh ha joo ju min cha woo koo goo gu na ra seong sung bang pyo ma wang li liu chen zhang ' +
    'huang lin zhou wu xu zhong qian dong shen he guo ning suh'
  ).split(' '),
)

/**
 * Les graphies d'un nom : entier, puis sans le nom de famille, qu'il soit devant
 * (« Kim Donghan ») ou derrière (« Mark Lee »).
 */
export function nameKeys(...names: (string | null | undefined)[]): Set<string> {
  const keys = new Set<string>()
  for (const name of names) {
    if (!name) continue
    const words = name.replace(',', ' ').trim().split(/\s+/)
    keys.add(compact(words.join('')))
    for (const part of [words.slice(1), words.slice(0, -1)]) {
      const key = compact(part.join(''))
      if (!FAMILY_NAMES.has(key)) keys.add(key)
    }
  }
  keys.delete('')
  return keys
}

/**
 * Dans UN groupe, « Kenshin » et « Sakurada Kenshin » sont une seule personne :
 * l'un est le prénom de l'autre, et les dates de naissance ne se contredisent pas.
 * « Kim Minji » et « Lee Minji », elles, restent deux personnes.
 */
export function samePersonInGroup(a: NamedPerson, b: NamedPerson): boolean {
  if (a.birthday && b.birthday && a.birthday !== b.birthday) return false
  return (
    nameKeys(a.stage_name).has(compact(b.stage_name)) ||
    nameKeys(b.stage_name).has(compact(a.stage_name))
  )
}

interface NamedPerson {
  stage_name: string
  birthday: string | null
}

/** Son nom en coréen, parmi ses autres noms. Le premier est celui de la scène. */
export const koreanName = (names: readonly string[] | null): string | undefined =>
  names?.find((name) => /[가-힣]/.test(name))
