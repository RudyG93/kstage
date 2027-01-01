import type { FormEvent } from 'react'

/** La touche « Rechercher » d'un téléphone range le clavier, qui cachait la moitié des résultats. */
export function hideKeyboard(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  event.currentTarget.querySelector('input')?.blur()
}
