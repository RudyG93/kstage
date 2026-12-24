import { globSync, readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { PhotoCredit } from '@/components/member/photo-credit'
import { isChosenByHand, originOf } from '@/lib/images/portraits'

vi.mock('@/lib/i18n/server', () => ({
  getT:
    async () =>
    (text: string, vars: Record<string, string> = {}) =>
      text.replace(/\{(\w+)\}/g, (_, name) => vars[name]),
}))

const credit = {
  author: 'TV10',
  license: 'CC BY 3.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/3.0',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Mark.jpg',
}
const read = async (value: unknown) => renderToStaticMarkup(await PhotoCredit({ credit: value }))

/** Une photo libre s'affiche à une condition : dire qui l'a prise et sous quelle licence. */
describe('le crédit d’une photo libre', () => {
  it('se lit à l’écran, avec ses deux liens', async () => {
    const html = await read(credit)
    expect(html.replace(/<[^>]+>/g, '')).toBe('Photo: TV10, CC BY 3.0, cropped')
    expect(html).toContain(credit.sourceUrl)
    expect(html).toContain(credit.licenseUrl)
  })

  it('un portrait tiré d’une vidéo mène à la vidéo', async () => {
    const { photo_credit } = originOf({ id: 'BCpZV4kt_EY', channel: 'KANDIS' })
    const html = await read(photo_credit)
    expect(html.replace(/<[^>]+>/g, '')).toBe('Photo: KANDIS, YouTube, cropped')
    expect(html).toContain('https://www.youtube.com/watch?v=BCpZV4kt_EY')
  })

  it('aucun robot ne remplace un portrait choisi à la main', () => {
    for (const video of [null, { id: 'BCpZV4kt_EY', channel: 'KANDIS' }])
      expect(isChosenByHand(originOf(video).photo_source_key)).toBe(true)
    expect(isChosenByHand('commons:12')).toBe(false)
  })

  it('n’affiche rien pour les autres photos, ni pour une adresse piégée', async () => {
    expect(await read(null)).toBe('')
    expect(await read({ ...credit, sourceUrl: 'javascript:alert(1)' })).toBe('')
  })

  it('est sur la page de chaque artiste, membre ou soliste', () => {
    for (const view of ['member-view', 'solo-view'])
      expect(readFileSync(`src/app/artists/[slug]/${view}.tsx`, 'utf8')).toContain('<PhotoCredit')
  })

  it('suit la photo : écrire l’une sans l’autre créditerait la mauvaise personne', () => {
    const count = (code: string, field: string) => code.split(`${field}: `).length
    const forgotten = globSync('src/**/*.ts').filter((file) => {
      if (/\.test\.ts$|types\/database/.test(file)) return false
      const code = readFileSync(file, 'utf8')
      return (
        code.includes('.update(') && count(code, 'photo_source_key') !== count(code, 'photo_credit')
      )
    })
    expect(forgotten).toEqual([])
  })
})
