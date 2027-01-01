// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { PlainMessage } from '@/lib/i18n/translate'
import { useServerForm } from './use-server-form'

afterEach(cleanup)

type State = { error: PlainMessage } | { ok: true } | null

function Form({ action, onDone }: { action: () => Promise<State>; onDone?: () => void }) {
  const { error, form } = useServerForm(action, onDone)
  return (
    <form {...form}>
      <input name="username" aria-label="pseudo" />
      <button type="submit">envoyer</button>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}
const field = () => screen.getByLabelText<HTMLInputElement>('pseudo')
const send = (text: string) => {
  fireEvent.change(field(), { target: { value: text } })
  fireEvent.click(screen.getByRole('button'))
}

// React vide un formulaire après chaque envoi, même refusé : tout était à retaper.
it('refusé : ce qu’on a écrit reste, avec la raison', async () => {
  render(<Form action={async () => ({ error: 'That username is already taken.' })} />)
  send('mina')
  await screen.findByText('That username is already taken.')
  expect(field()).toHaveValue('mina')
})

// Sans réseau, l'action lève une erreur : toute la page devenait l'écran d'erreur.
it('hors réseau : la page reste, et on peut renvoyer', async () => {
  const action = vi
    .fn<() => Promise<State>>()
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValueOnce({ ok: true })
  const onDone = vi.fn()
  render(<Form action={action} onDone={onDone} />)
  send('mina')
  await screen.findByText('That didn’t go through. Check your connection, then try again.')
  expect(field()).toHaveValue('mina')
  expect(onDone).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button'))
  await waitFor(() => expect(field()).toHaveValue(''))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(onDone).toHaveBeenCalledTimes(1)
})
