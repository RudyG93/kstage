import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const drawn = vi.hoisted(() => ({ element: null as ReactElement | null }))
vi.mock('next/og', () => ({
  ImageResponse: class {
    constructor(element: ReactElement) {
      drawn.element = element
    }
    // Un PNG d'un seul point.
    arrayBuffer = async () =>
      Uint8Array.from(
        atob(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        ),
        (c) => c.charCodeAt(0),
      ).buffer
  },
}))

import { artistPhoto, career, clipPhotos, shareCard, titleSize } from './share-card'

const CREDIT = {
  author: 'Teemeah',
  license: 'CC BY-SA 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:X.jpg',
}
const draw = async (card: Parameters<typeof shareCard>[0]) => {
  const response = await shareCard(card)
  expect(response.headers.get('content-type')).toBe('image/jpeg')
  return renderToStaticMarkup(drawn.element)
}

afterEach(() => vi.unstubAllGlobals())

describe('la photo de la carte', () => {
  const answers: Record<string, Response> = {
    'https://x.test/morte.jpg': new Response('', { status: 404 }),
    // `next/og` ne sait pas lire le WebP : la carte sortirait vide.
    'https://x.test/web.webp': new Response('w', { headers: { 'content-type': 'image/webp' } }),
    'https://x.test/bonne.jpg': new Response('b', { headers: { 'content-type': 'image/jpeg' } }),
  }
  const stub = () =>
    vi.stubGlobal(
      'fetch',
      async (url: string) => answers[url]?.clone() ?? Promise.reject(new Error()),
    )

  it('est la première qui arrive, et montre son auteur si elle est libre', async () => {
    stub()
    const html = await draw({
      kicker: 'Soloist',
      title: 'Taeyong',
      photos: [
        { url: 'https://x.test/morte.jpg', credit: { ...CREDIT, author: 'Autre' } },
        { url: 'https://x.test/web.webp' },
        { url: 'https://x.test/bonne.jpg', credit: CREDIT },
      ],
    })
    expect(html).toContain('data:image/jpeg;base64,Yg==')
    expect(html).toContain('Photo: Teemeah, CC BY-SA 4.0, cropped')
    expect(html).not.toContain('Autre')
  })

  it('aucune n’arrive : la carte reste, sans auteur', async () => {
    stub()
    const html = await draw({
      kicker: 'K-pop group',
      title: 'aespa',
      photos: [{ url: 'https://x.test/injoignable.jpg', credit: CREDIT }],
    })
    expect(html).toContain('aespa')
    expect(html).not.toContain('<img')
    expect(html).not.toContain('Photo:')
  })
})

it('l’image d’un soliste vient avec l’auteur de sa photo', () => {
  const members = [
    { photo_url: 'https://x.test/a.webp', photo_credit: CREDIT },
    { photo_url: 'https://x.test/b.webp', photo_credit: null },
  ]
  expect(artistPhoto({ image_url: 'https://x.test/a.webp', members })[0].credit).toEqual(CREDIT)
  expect(artistPhoto({ image_url: 'https://x.test/b.webp', members })[0].credit).toBeNull()
  expect(artistPhoto({ image_url: null, members })).toEqual([])
})

it('un clip a deux vignettes possibles, un autre lien aucune', () => {
  expect(clipPhotos('https://youtu.be/HHDWCfLk4lw')).toHaveLength(2)
  expect(clipPhotos('https://open.spotify.com/album/x')).toEqual([])
})

it('agence et année des débuts, quand on les connaît', () => {
  expect(career({ agency: 'YG Entertainment', debut_date: '2016-08-08' })).toBe(
    'YG Entertainment · since 2016',
  )
  expect(career({ agency: null, debut_date: null })).toBe('')
})

describe('la taille du titre', () => {
  it('un nom court se voit de loin, un long titre tient en entier', () => {
    expect(titleSize('IVE', 542)).toBe(128)
    expect(titleSize('the collective soul and unconscious: chapter two', 542)).toBeLessThan(80)
  })
  it('un mot long n’est jamais coupé', () => {
    for (const word of ['BABYMONSTER', 'ZEROBASEONE', 'Entertainment'])
      expect(titleSize(word, 542) * word.length * 0.52).toBeLessThan(542)
  })
})
