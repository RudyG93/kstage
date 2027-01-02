import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { LinksBar } from './links-bar'

// 4MINUTE, CRAVITY et UP10TION : trois des dix formes trouvées en base le 2027-01-02.
it.each([
  'https://music.apple.com/kr/artist/371898647',
  'https://music.apple.com/us/artist/cravity/371898647',
  'https://music.apple.com/gb/artist/371898647',
])('%s s’ouvre dans la boutique du visiteur', (apple_music) => {
  const spotify = 'https://open.spotify.com/artist/5rt4EMFTcZCEvyvU4tIzPC'
  const html = renderToStaticMarkup(<LinksBar links={{ apple_music, spotify }} />)
  expect([...html.matchAll(/href="([^"]+)"/g)].map(([, href]) => href)).toEqual([
    spotify,
    'https://geo.music.apple.com/artist/371898647',
  ])
})
