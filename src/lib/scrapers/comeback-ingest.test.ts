import { describe, it, expect, vi } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import {
  ingestComebacks,
  isPlaceholderTitle,
  isUntitledRelease,
  matchGroups,
  resolveMovedDate,
  resolveNearDup,
  shouldUpgradeTitle,
  type NearDupRow,
} from './comeback-ingest'

const DAY = 86_400_000
const WINDOW = 3 * DAY

const near = (over: Partial<NearDupRow> = {}): NearDupRow => ({
  id: 'e1',
  t: Date.parse('2026-08-01T15:00:00Z'),
  status: 'tentative',
  imageUrl: null,
  title: 'Some Single',
  ...over,
})

// Upgrade de titre (cas OURBIRTHDAY) : le placeholder
// « {groupe} debut » prend le vrai nom du single quand la source l'apporte.
describe('shouldUpgradeTitle', () => {
  it('upgrade un placeholder vers un vrai titre', () => {
    expect(shouldUpgradeTitle('OURBIRTHDAY debut', 'Candy Bomb', 'OURBIRTHDAY')).toBe(true)
  })
  it('ne touche jamais un titre déjà réel', () => {
    expect(shouldUpgradeTitle('Candy Bomb', 'Autre Titre', 'OURBIRTHDAY')).toBe(false)
  })
  it("n'upgrade pas placeholder → placeholder ni vers un titre vide", () => {
    expect(shouldUpgradeTitle('OURBIRTHDAY debut', 'ourbirthday Debut', 'OURBIRTHDAY')).toBe(false)
    expect(shouldUpgradeTitle('OURBIRTHDAY debut', '', 'OURBIRTHDAY')).toBe(false)
    expect(shouldUpgradeTitle('OURBIRTHDAY debut', null, 'OURBIRTHDAY')).toBe(false)
  })
})

// Fusion des annonces plus précises : une tentative (minuit
// KST technique, ex. wikipedia) doit être PROMUE quand la source précise
// (kpopofficial, heure exacte, confirmed) arrive — pas ignorée à jamais.
describe('resolveNearDup', () => {
  it('aucun near dans la fenêtre → insert', () => {
    const candidate = { startAt: '2026-08-10T09:00:00Z', status: 'confirmed' }
    expect(resolveNearDup(candidate, [near()], WINDOW)).toBe('insert')
  })

  it('candidat confirmed vs near tentative → upgrade (id + image du near)', () => {
    const candidate = { startAt: '2026-08-02T09:00:00Z', status: 'confirmed' }
    expect(resolveNearDup(candidate, [near()], WINDOW)).toEqual({
      upgradeId: 'e1',
      imageUrl: null,
    })
  })

  it('confirmed vs confirmed → skip (comportement historique)', () => {
    const candidate = { startAt: '2026-08-02T09:00:00Z', status: 'confirmed' }
    expect(resolveNearDup(candidate, [near({ status: 'confirmed' })], WINDOW)).toBe('skip')
  })

  it('candidat tentative vs near confirmed → skip (jamais de downgrade)', () => {
    const candidate = { startAt: '2026-08-02T09:00:00Z', status: 'tentative' }
    expect(resolveNearDup(candidate, [near({ status: 'confirmed' })], WINDOW)).toBe('skip')
  })

  it('idempotence du 2ᵉ run : le near promu (confirmed) → skip, pas de yo-yo', () => {
    const candidate = { startAt: '2026-08-02T09:00:00Z', status: 'confirmed' }
    const first = resolveNearDup(candidate, [near()], WINDOW)
    expect(first).toHaveProperty('upgradeId')
    // Après l'upgrade, le near est confirmed à la nouvelle heure.
    const afterUpgrade = [near({ status: 'confirmed', t: Date.parse(candidate.startAt) })]
    expect(resolveNearDup(candidate, afterUpgrade, WINDOW)).toBe('skip')
  })
})

describe('isUntitledRelease — descripteur de format vs vrai nom (2026-08-22)', () => {
  const descriptors = [
    'NCT 127 7th Full Album (2026)',
    'SF9 2nd Album (2026)',
    'BOYNEXTDOOR 2nd Japanese Digital Single (2026)',
    'ATEEZ Japan 5th Single (2026)',
    'ARTMS Pre-release Single (2026)',
    '82MAJOR Comeback Coming Soon (2026)',
  ]
  it.each(descriptors)('reconnait « %s » comme non titré', (t) => {
    expect(isUntitledRelease(t)).toBe(true)
  })

  const realTitles = [
    // kpopofficial une fois l'album nommé
    'NCT 127 7th Album – BLINGY (2026)',
    'NEXZ 4th Mini Album – SAUCIN’ (2026)',
    'SF9 2nd Album – TENACITY (2026)',
    'MINHO (SHINee) 2nd Mini Album – Make it hot (2026)',
    // Wikipedia : des noms nus, SANS tiret — c'est pourquoi la règle ne peut
    // pas être « le titre n'a pas de tiret ».
    'Mark on Me',
    'Blue Mode',
    'This & That',
    'Flavor',
    'PHASE 1: Soft Violence',
    // fandom
    'Hungry (Side A)',
  ]
  it.each(realTitles)('laisse passer « %s »', (t) => {
    expect(isUntitledRelease(t)).toBe(false)
  })
})

describe('shouldUpgradeTitle — cas NCT 127 / BLINGY', () => {
  it('remplace le descripteur de format par le nom de l’album', () => {
    expect(
      shouldUpgradeTitle(
        'NCT 127 7th Full Album (2026)',
        'NCT 127 7th Album – BLINGY (2026)',
        'NCT 127',
      ),
    ).toBe(true)
  })

  it('ne remplace jamais un vrai titre par un descripteur', () => {
    expect(
      shouldUpgradeTitle(
        'NCT 127 7th Album – BLINGY (2026)',
        'NCT 127 7th Full Album (2026)',
        'NCT 127',
      ),
    ).toBe(false)
  })

  it('garde le comportement historique sur « {groupe} debut »', () => {
    expect(
      shouldUpgradeTitle(
        'OURBIRTHDAY debut',
        'OURBIRTHDAY 1st Single – Our Birthday (2026)',
        'OURBIRTHDAY',
      ),
    ).toBe(true)
  })
})

// Attribution d'un comeback à un ou plusieurs groupes (balayage 2026-08-23).
describe('matchGroups', () => {
  const G = [
    { id: 'bp', slug: 'blackpink', name: 'BLACKPINK' },
    { id: 'jn', slug: 'jennie', name: 'Jennie' },
    { id: 'sk', slug: 'stray-kids', name: 'Stray Kids' },
    { id: 'ae', slug: 'aespa', name: 'aespa' },
  ]

  it('match direct', () => {
    expect(matchGroups('aespa', G).map((g) => g.slug)).toEqual(['aespa'])
  })

  it("l'édition japonaise ne change pas le groupe", () => {
    expect(matchGroups('aespa (JP)', G).map((g) => g.slug)).toEqual(['aespa'])
  })

  it("l'édition CORÉENNE non plus — elle était lue comme un nom de groupe et le comeback tombait", () => {
    expect(matchGroups('aespa (KR)', G).map((g) => g.slug)).toEqual(['aespa'])
    expect(matchGroups('aespa (Korean)', G).map((g) => g.slug)).toEqual(['aespa'])
  })

  it('une collab donne un event par groupe', () => {
    expect(
      matchGroups('aespa x BLACKPINK', G)
        .map((g) => g.slug)
        .sort(),
    ).toEqual(['aespa', 'blackpink'])
  })

  it("un soliste qui a sa fiche garde sa sortie : elle n'appartient pas au groupe parent", () => {
    expect(matchGroups('Jennie (BLACKPINK)', G).map((g) => g.slug)).toEqual(['jennie'])
  })

  it("un membre SANS fiche se rattache au parent (le repli d'origine)", () => {
    expect(matchGroups('HAN (Stray Kids)', G).map((g) => g.slug)).toEqual(['stray-kids'])
  })

  it('un homonyme qui a sa page ne prend pas la sortie : Hyunjin de Loossemble', () => {
    const artists = [
      ...G,
      { id: 'h', slug: 'hyunjin-loossemble', name: 'HyunJin', homes: ['Loossemble'] },
      { id: 'j', slug: 'jaehyun-nct-127', name: 'Jaehyun', homes: ['NCT 127'] },
      { id: 'e', slug: 'evan', name: 'Evan', aliases: ['Heeseung'], homes: ['ENHYPEN'] },
    ]
    const slugs = (credit: string) => matchGroups(credit, artists).map(({ slug }) => slug)
    expect(slugs('HYUNJIN (Stray Kids)')).toEqual(['stray-kids'])
    expect(slugs('HYUNJIN (Loossemble)')).toEqual(['hyunjin-loossemble'])
    expect(slugs('JAEHYUN (NCT)')).toEqual(['jaehyun-nct-127'])
    expect(slugs('HEESEUNG (ENHYPEN)')).toEqual(['evan'])
  })

  it('un groupe n’est pas un soliste : « Ace (VAV) » n’est pas A.C.E', () => {
    const artists = [
      { id: 'ace', slug: 'ace', name: 'A.C.E', isSolo: false },
      { id: 'chuu', slug: 'chuu', name: 'Chuu', isSolo: true },
    ]
    expect(matchGroups('Ace (VAV)', artists)).toEqual([])
    // Une soliste dont le groupe n'est pas chez nous reste reconnue.
    expect(matchGroups('CHUU (LOONA)', artists).map(({ slug }) => slug)).toEqual(['chuu'])
  })

  it('le titre de sa page sur le wiki le désigne, quelle que soit la parenthèse', () => {
    const artists = [
      { id: 'e', slug: 'evan', name: 'Evan', homes: ['ENHYPEN'], wikiPage: 'Evan (born 2001)' },
      { id: 'w', slug: 'wonho', name: 'Wonho', homes: ['MONSTA X'], wikiPage: 'Wonho (singer)' },
      { id: 'm', slug: 'mark', name: 'Mark', homes: ['NCT 127'], wikiPage: 'Mark Lee' },
      { id: 's', slug: 'somi', name: 'Somi', wikiPage: null },
    ]
    const slugs = (credit: string) => matchGroups(credit, artists).map(({ slug }) => slug)
    expect(slugs('Evan (born 2001)')).toEqual(['evan'])
    expect(slugs('Wonho (singer)')).toEqual(['wonho'])
    expect(slugs('Mark Lee')).toEqual(['mark'])
    // Un autre Evan reste un inconnu.
    expect(slugs('Evan (born 1999)')).toEqual([])
  })

  it('un artiste inconnu ne rattache rien', () => {
    expect(matchGroups('Groupe Inexistant', G)).toEqual([])
  })
})

describe('isPlaceholderTitle', () => {
  it('matche le titre generique pose par l’ingest debuts', () => {
    expect(isPlaceholderTitle('OURBIRTHDAY debut', 'OURBIRTHDAY')).toBe(true)
    expect(isPlaceholderTitle('ourbirthday Debut', 'OURBIRTHDAY')).toBe(true)
  })
  it('ne matche pas un vrai titre de single', () => {
    expect(isPlaceholderTitle('Candy Shower', 'OURBIRTHDAY')).toBe(false)
    expect(isPlaceholderTitle('OURBIRTHDAY debut single', 'OURBIRTHDAY')).toBe(false)
  })
})

describe('resolveMovedDate — report annoncé par la même source', () => {
  const now = '2026-12-23T00:00:00.000Z'
  const at = (start_at: string, status = 'tentative') => ({ start_at, status })
  const to = (startAt: string, status: 'tentative' | 'confirmed' = 'tentative') => ({
    startAt,
    status,
  })

  it('suit un report de date', () => {
    expect(
      resolveMovedDate(at('2027-01-10T15:00:00+00:00'), to('2027-01-17T15:00:00.000Z'), now),
    ).toEqual({ start_at: '2027-01-17T15:00:00.000Z', status: 'tentative' })
  })
  it('prend l’heure quand la source finit par la donner', () => {
    expect(
      resolveMovedDate(
        at('2027-01-10T15:00:00+00:00'),
        to('2027-01-11T09:00:00.000Z', 'confirmed'),
        now,
      ),
    ).toEqual({ start_at: '2027-01-11T09:00:00.000Z', status: 'confirmed' })
  })
  it('ne change rien si la date est la même, dans le passé, ou moins précise', () => {
    const jan11 = '2027-01-10T15:00:00.000Z'
    expect(resolveMovedDate(at('2027-01-10T15:00:00+00:00'), to(jan11), now)).toBeNull()
    expect(resolveMovedDate(at(jan11), to('2026-12-01T15:00:00.000Z'), now)).toBeNull()
    expect(resolveMovedDate(at('2027-01-11T09:00:00.000Z', 'confirmed'), to(jan11), now)).toBeNull()
  })
})

describe('ingestComebacks', () => {
  const page = 'https://kpop.fandom.com/wiki/The_Energy_Part.1'
  const artists = [
    { id: 'boyz', slug: 'the-boyz', name: 'The Boyz', members: ['Eric'] },
    { id: 'eric', slug: 'eric', name: 'Eric', homes: ['The Boyz'] },
  ]
  const announced = (artist: string) => ({
    artist,
    title: 'The Energy Part.1',
    sourceUrl: page,
    startAt: '2099-01-20T09:00:00.000Z',
    status: 'confirmed' as const,
    imageUrl: null,
  })
  const known = (group_id: string, hidden = false) => ({
    id: 'e1',
    group_id,
    type: 'release',
    source_url: page,
    title: 'The Energy Part.1',
    start_at: '2099-01-20T09:00:00.000Z',
    status: 'confirmed',
    hidden,
  })
  const ownersAfter = async (artist: string, events: ReturnType<typeof known>[]) => {
    await ingestComebacks([announced(artist)], 'wiki', artists, fakeDb({ events }), {
      crossSourceDedupeDays: 3,
    })
    return events.map(({ group_id }) => group_id)
  }

  it('annoncée chez son groupe avant qu’il ait sa page : elle le suit, une seule fois', async () => {
    expect(await ownersAfter('Eric (The Boyz)', [known('boyz')])).toEqual(['eric'])
    // Masquée chez le groupe : elle y reste, et la sienne arrive.
    expect(await ownersAfter('Eric (The Boyz)', [known('boyz', true)])).toEqual(['boyz', 'eric'])
  })

  it('à deux, chacun garde la sienne', async () => {
    expect(await ownersAfter('Eric x The Boyz', [known('boyz')])).toEqual(['boyz', 'eric'])
  })

  it('la base ne répond pas : rien n’est ajouté, et le robot le dit', async () => {
    const insert = vi.fn()
    const silent = {
      select: () => silent,
      in: () => silent,
      throwOnError: () => Promise.reject(new Error('délai dépassé')),
      insert,
    }
    const database = { from: () => silent } as unknown as ReturnType<typeof fakeDb>
    await expect(
      ingestComebacks([announced('Eric')], 'wiki', artists, database, {}),
    ).rejects.toThrow('délai dépassé')
    expect(insert).not.toHaveBeenCalled()
  })
})
