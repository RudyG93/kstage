import { expect, it, vi } from 'vitest'

vi.hoisted(() => (process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME = 'nuage'))
const { faceCrop } = await import('./cloudinary')
const { RESCUE_IMAGES } = await import('./rescue')
const { default: loader } = await import('../../../image-loader')

const CLIP = 'https://i.ytimg.com/vi/hfWWSydeWio/hq720.jpg'

/** Le script du layout, et une image dont Cloudinary, ou tout le monde, refuse l'adresse. */
function load(src: string, isDead: (url: string) => boolean) {
  const on: Record<string, (event: { target: unknown }) => void> = {}
  new Function('document', RESCUE_IMAGES)({
    addEventListener: (type: string, listener: (event: { target: unknown }) => void) =>
      (on[type] = listener),
  })
  const attributes = new Set(['srcset'])
  const target = {
    tagName: 'IMG',
    currentSrc: src,
    removeAttribute: (name: string) => attributes.delete(name),
    toggleAttribute: (name: string, isOn: boolean) =>
      isOn ? attributes.add(name) : attributes.delete(name),
    set src(url: string) {
      this.currentSrc = url
      on[isDead(url) ? 'error' : 'load']({ target })
    },
  }
  on[isDead(src) ? 'error' : 'load']({ target })
  return { shown: target.currentSrc, attributes: [...attributes] }
}

it.each([
  ['un clip, sans ses bandes noires', faceCrop(CLIP, 64, 64)],
  ['une image à la largeur demandée', loader({ src: CLIP, width: 360 })],
  ['une image recadrée, à une autre largeur', loader({ src: faceCrop(CLIP, 200, 200), width: 96 })],
])('Cloudinary ne répond plus : %s vient de sa source', (_, sent) => {
  expect(sent).toContain('res.cloudinary.com')
  expect(load(sent, (url) => url.includes('cloudinary'))).toEqual({ shown: CLIP, attributes: [] })
})

it('une image morte partout laisse sa case vide, sans tourner en rond', () => {
  const { shown, attributes } = load(faceCrop(CLIP, 64, 64), () => true)
  expect(shown).toBe(CLIP)
  expect(attributes).toEqual(['data-dead'])
})
