import { redirect } from 'next/navigation'
import { expect, it } from 'vitest'
import { reachable } from './reachable'

it('laisse passer la réponse, et la redirection de Next', async () => {
  expect(await reachable(async (n: number) => n + 1)(1)).toBe(2)
  const signIn = reachable(async () => redirect('/calendar'))
  await expect(signIn()).rejects.toThrow('NEXT_REDIRECT')
})

it('une panne devient une phrase', async () => {
  const answer = await reachable(async () => {
    throw new TypeError('Failed to fetch')
  })()
  expect(answer).toEqual({
    error: 'That didn’t go through. Check your connection, then try again.',
  })
})
