import { describe, it, expect, beforeAll, vi } from 'vitest'

vi.hoisted(() => (process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME = 'nuage'))
const { cloudinaryProxy, faceCrop, isOwnStorageUrl } = await import('./cloudinary')
const { default: loader } = await import('../../../image-loader')

// `avatar_url` est écrit par l'utilisateur : la policy « profiles: update own »
// contrôle la ligne, pas les colonnes, et la clé anon est dans le bundle.
// L'URL servie BRUTE (sans proxy) doit donc être reconnue par son ORIGINE.
describe('isOwnStorageUrl', () => {
  beforeAll(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://projet.supabase.co'
  })

  it('accepte une URL de notre bucket', () => {
    expect(
      isOwnStorageUrl('https://projet.supabase.co/storage/v1/object/public/avatars/u/x.jpg'),
    ).toBe(true)
  })

  it('refuse un hôte étranger qui IMITE le chemin de storage', () => {
    // Le test précédent était un `includes('/storage/v1/object/')` : celui-ci
    // le passait, et l'image partait brute chez l'attaquant — une IP de lecteur
    // récoltée à chaque affichage du commentaire.
    expect(
      isOwnStorageUrl('https://attaquant.example/storage/v1/object/public/avatars/u/x.png'),
    ).toBe(false)
  })

  it('refuse un sous-domaine qui contient notre hôte', () => {
    expect(isOwnStorageUrl('https://projet.supabase.co.attaquant.example/x.png')).toBe(false)
  })

  it("refuse un hôte en préfixe d'un chemin", () => {
    expect(isOwnStorageUrl('https://attaquant.example/https://projet.supabase.co/x.png')).toBe(
      false,
    )
  })

  it('refuse ce qui n’est pas une URL', () => {
    expect(isOwnStorageUrl('blob:abc')).toBe(false)
    expect(isOwnStorageUrl('')).toBe(false)
    expect(isOwnStorageUrl('pas une url')).toBe(false)
  })
})

it('faceCrop : une vignette de clip perd ses bandes noires, un portrait reste entier', () => {
  const clip = faceCrop('https://i.ytimg.com/vi/_gyultVTesk/hq720.jpg', 64, 64)
  expect(clip).toContain('/fetch/e_trim:10/c_fill,g_auto,w_64,h_64,')
  const portrait = faceCrop('https://projet.supabase.co/member-photos/rm.webp', 64, 64)
  expect(portrait).toContain('/fetch/c_fill,g_auto,w_64,h_64,')
  // Dans l'aperçu d'un envoi, l'image est encore dans le navigateur.
  expect(faceCrop('blob:https://kstage.vercel.app/1', 64, 64)).toMatch(/^blob:/)
})

// Un écran choisit la largeur qui lui convient. Les vignettes de clips étaient servies à une seule,
// quel que soit l'écran : trop lourdes dans une grille, floues en petit sur un téléphone.
it.each(['https://i.ytimg.com/vi/_gyultVTesk/hq720.jpg', 'https://projet.supabase.co/rm.webp'])(
  'image-loader : %s sort à la largeur demandée, sans perdre son cadrage',
  (url) => {
    expect(loader({ src: faceCrop(url, 600, 400), width: 300 })).toBe(faceCrop(url, 300, 200))
    expect(loader({ src: cloudinaryProxy(url, 600), width: 300 })).toBe(cloudinaryProxy(url, 300))
    expect(loader({ src: url, width: 300 })).toBe(cloudinaryProxy(url, 300))
  },
)
