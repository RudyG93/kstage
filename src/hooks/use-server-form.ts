'use client'

import {
  startTransition,
  useActionState,
  useEffect,
  useEffectEvent,
  useRef,
  type FormEvent,
} from 'react'
import { isRefused, reachable } from '@/lib/reachable'

/**
 * Un formulaire qui garde ce qu'on y a écrit quand l'envoi est refusé. React vide un formulaire
 * après chaque envoi, même raté : pseudo déjà pris, commentaire trop rapide, tout était à retaper.
 */
export function useServerForm<State>(
  action: (previous: State, data: FormData) => Promise<State>,
  /** Une fois par envoi accepté. */
  onDone?: () => void,
) {
  const [state, send, pending] = useActionState(
    (_: unknown, data: FormData) => reachable(action)(null as State, data),
    null,
  )
  const sent = useRef<HTMLFormElement>(null)
  const isDone = state !== null && !isRefused(state)
  const finish = useEffectEvent(() => {
    sent.current?.reset()
    onDone?.()
  })
  useEffect(() => {
    if (isDone) finish()
  }, [isDone, state])

  return {
    isDone,
    error: isRefused(state) ? state.error : null,
    pending,
    form: {
      // Pour qui envoie avant que la page soit prête.
      action: send,
      onSubmit(event: FormEvent<HTMLFormElement>) {
        // Envoyé par nous : React ne vide que les formulaires qu'il envoie lui-même.
        event.preventDefault()
        sent.current = event.currentTarget
        const data = new FormData(event.currentTarget)
        startTransition(() => send(data))
      },
    },
  }
}
