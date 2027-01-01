import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchCategoryPages } from './kpop-wiki/client'
import { patientFetch } from './patient-fetch'

type Answer = () => Response | Promise<Response>
const late: Answer = () => Promise.reject(new DOMException('trop long', 'TimeoutError'))
/** L'en-tête arrive, puis la liaison se coupe. */
const cut: Answer = () =>
  new Response(new ReadableStream({ pull: (stream) => stream.error(new Error('coupé')) }))
const says =
  (text: string, status?: number): Answer =>
  () =>
    new Response(text, { status })

let asked = 0
const answer = (...answers: Answer[]) => {
  asked = 0
  vi.stubGlobal('fetch', async () => answers[Math.min(asked++, answers.length - 1)]())
}
/** Sans attendre pour de vrai entre deux essais. */
const finish = async <T>(work: Promise<T>): Promise<T> => {
  work.catch(() => {})
  await vi.runAllTimersAsync()
  return work
}
let site = 0
/** Un autre site à chaque test : le robot se souvient de ceux qui sont en panne. */
const page = () => `https://site-${site}.test/page`

beforeEach(() => {
  vi.useFakeTimers()
  site++
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('patientFetch', () => {
  it('redemande une page trop longue, coupée en route, ou que le site n’a pas pu rendre', async () => {
    for (const trouble of [late, cut, says('', 503), says('', 429)]) {
      answer(trouble, says('la page'))
      const res = await finish(patientFetch(page()))
      expect([res.status, await res.text(), asked]).toEqual([200, 'la page', 2])
    }
  })

  it('n’insiste pas pour une page qui n’existe pas, ou qu’on nous refuse', async () => {
    for (const status of [404, 403]) {
      answer(says('', status))
      expect((await finish(patientFetch(page()))).status).toBe(status)
      expect(asked).toBe(1)
    }
  })

  it('renonce au troisième essai, puis n’en fait plus qu’un par page sur ce site', async () => {
    answer(late)
    await expect(finish(patientFetch(page()))).rejects.toThrow('trop long')
    expect(asked).toBe(3)
    await expect(finish(patientFetch(`${page()}-2`))).rejects.toThrow('trop long')
    expect(asked).toBe(4)
    // Il répond de nouveau : il a droit à ses essais.
    answer(says('la page'))
    await finish(patientFetch(page()))
    answer(late, says('la page'))
    expect((await finish(patientFetch(page()))).status).toBe(200)
  })
})

it('le wiki : un accroc ne coûte rien, une panne ne coûte que la suite', async () => {
  const list = (title: string, next?: string): Answer =>
    says(
      JSON.stringify({
        ...(next ? { continue: { gcmcontinue: next } } : {}),
        query: { pages: [{ title, revisions: [{ slots: { main: { content: title } } }] }] },
      }),
    )
  const read = () => finish(fetchCategoryPages('2026 releases', 100))
  const titles = ({ pages }: Awaited<ReturnType<typeof read>>) => pages.map(({ title }) => title)

  answer(list('Dang', '2'), late, list('On My Way'))
  const whole = await read()
  expect([titles(whole), whole.error]).toEqual([['Dang', 'On My Way'], null])

  answer(list('Dang', '2'), late)
  const partial = await read()
  expect(titles(partial)).toEqual(['Dang'])
  expect(partial.error).toContain('trop long')
})
