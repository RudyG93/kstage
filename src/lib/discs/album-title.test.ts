import { describe, expect, it } from 'vitest'
import { albumKind, albumTitle, isVariant, originalOf } from './album-title'

// Vrais noms, lus chez Apple Music le 27/12/2026.
describe('albumTitle', () => {
  it.each([
    ['EXIST - The 7th Album', 'EXIST'],
    ["The 2nd Mini Album 'Overdose' - EP", 'Overdose'],
    ["IU 5th Album 'LILAC'", 'LILAC'],
    ["The 1st Album 'XOXO' (Repackage)", 'XOXO (Repackage)'],
    ['THE POWER OF MUSIC – The 4th Album ‘THE WAR’ Repackage - EP', 'THE POWER OF MUSIC'],
    ['LOVE SHOT – The 5th Album Repackage - EP', 'LOVE SHOT'],
    ["DON'T FIGHT THE FEELING - Special Album - EP", "DON'T FIGHT THE FEELING"],
    ['Mama (The 1st Mini Album) - EP', 'Mama'],
    ['SF9 3rd Mini Album [ Knights of the Sun ] - EP', 'Knights of the Sun'],
    ['EPEX 2nd Album Youth Chapter 2 : YOUTH DEFICIENCY', 'Youth Chapter 2 : YOUTH DEFICIENCY'],
    ['The 1st Single Album - Things we love : H - Single', 'Things we love : H'],
    [
      "3rd Mini Album 'In a million noises, I'll be your harmony' - EP",
      "In a million noises, I'll be your harmony",
    ],
    ['Forever - SM STATION - Single', 'Forever'],
    ["CORTIS The 2nd EP 'GREENGREEN'", 'GREENGREEN'],
    ['TUIDE The 1st EP [TUNE & PLAY] - EP', 'TUNE & PLAY'],
    ['The Vision - The 1st Digital EP', 'The Vision'],
    ['The 3rd Digital Single BRUISE - Single', 'BRUISE'],
    ['ODD YOUTH 3rd Single (can′t go back) - Single', 'can′t go back'],
    ['NMIXX 1st Intermixxion Single <Funky Glitter Christmas> - Single', 'Funky Glitter Christmas'],
    ['XXL EP', 'XXL'],
    [
      'HELLO Chapter 1: Hello, Stranger (1st EP) [Japanese Version]',
      'HELLO Chapter 1: Hello, Stranger [Japanese Version]',
    ],
    ['Girls - The 2nd Mini Album (Apple Music Edition)', 'Girls'],
    // Rien à retirer : ces mots-là sont le titre.
    ["'The Story of Light' EP.3", "'The Story of Light' EP.3"],
    ['TREASURE EP.FIN : All To Action', 'TREASURE EP.FIN : All To Action'],
    ['&TWICE (Repackage)', '&TWICE (Repackage)'],
    ['THE ALBUM', 'THE ALBUM'],
    ['OH MY GIRL Japan 2nd Album', 'OH MY GIRL Japan 2nd Album'],
    ["I'VE MINE - EP", "I'VE MINE"],
    ["The Clan, Pt. 2.5 'Beautiful'", "The Clan, Pt. 2.5 'Beautiful'"],
    ['原 - Single', '原'],
  ])('%s → %s', (name, title) => {
    expect(albumTitle(name)).toBe(title)
  })
})

it.each([
  ['Talk to me - Single', 'single'],
  ['UXLXVE - EP', 'ep'],
  ['Drama - The 4th Mini Album', 'ep'],
  ['REVERXE - The 8th Album', 'album'],
])('%s : %s', (name, kind) => {
  expect(albumKind(name)).toBe(kind)
})

describe('isVariant', () => {
  it.each([
    'LEMONADE (Zedd Remix) - Single',
    'BONA BONA -JP ver.- - Single',
    'Echo (+1db)',
    'CHAT (_login_inst_ok niko) - Single',
    'Happy (Voice Memo)',
    'Just Like A Dream (A Capella)',
    'ICONIC BY MISTAKE (Instrumetal) - Single',
    'iScreaM Vol. 10 : Next Level Remixes - Single',
    'SUPER REAL ME (Sped Up) - EP',
    'LEMONADE - The 2nd Album (KARINA Special Ver.)',
    'LIGHTSABER Japanese Ver.- Single',
    'THE WAR - The 4th Album (Chinese Version)',
    'EXO PLANET #4 – The EℓyXiOn (dot) [Live]',
    'Super Star (From "Dream High 2," Pt. 4) - Single',
    'Pokémon 2023 (Original TV Series Soundtrack, Korea) - EP',
  ])('écarte %s', (name) => expect(isVariant(name)).toBe(true))

  it.each([
    'ALIVE - EP',
    'Overdose - EP',
    'WDA (Whole Different Animal) [feat. G-DRAGON] - Single',
    'LOVE DIVE - Single',
    'GO LIVE',
    'Live My Life - Single',
    'Regret of the Times (2024 aespa Remake Version) - SM STATION - Single',
    'Universe – Winter Special Album, 2017',
  ])('garde %s', (name) => expect(isVariant(name)).toBe(false))
})

// « Girls », le deuxième mini-album d'aespa, manquait sur sa page : Apple ne le vend qu'en
// « Apple Music Edition », et toute édition était jetée (Rudy, 27/12/2026).
describe('originalOf : le disque dont ce nom n’est qu’une édition', () => {
  it.each([
    ['Girls - The 2nd Mini Album (Apple Music Edition)', 'Girls'],
    ['NEW DNA (Apple Music Edition) - EP', 'NEW DNA'],
    ['LEMONADE - The 2nd Album (KARINA Special Ver.)', 'LEMONADE'],
    ['Social Path / Super Bowl -Japanese ver.- - EP', 'Social Path / Super Bowl'],
    ['GingaMingaYo (The Strange World) - Japanese Ver. - - EP', 'GingaMingaYo (The Strange World)'],
    // Un single dans une autre langue, un remix, un concert : jamais.
    ['KISS N TELL (English Ver.) - Single', null],
    ['LIGHTSABER Japanese Ver.- Single', null],
    ['BEAUTIFUL CHAOS: The Remixes', null],
    ['Live 2019 FNC KINGDOM -WINTER FOREST CAMP-', null],
    // Un vrai disque n'est l'édition de rien.
    ['Whiplash - The 5th Mini Album - EP', null],
  ])('%s → %s', (name, original) => expect(originalOf(name)).toBe(original))
})
