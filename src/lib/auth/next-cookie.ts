import { cookies } from 'next/headers'
import type { Route } from 'next'
import { safeNextPath } from './next-path'

const NEXT_COOKIE = 'kstage_next'

/**
 * Retient la page de retour quand la connexion passe par plusieurs étapes
 * (code reçu par mail, aller-retour chez Google ou Discord). Un cookie d'une
 * demi-heure évite de recopier `?next=` d'une URL à l'autre — et Supabase
 * n'accepte de toute façon que des adresses de retour déclarées à l'avance.
 *
 * `null` efface la page retenue lors d'une tentative précédente.
 */
export async function rememberNext(next: Route | null): Promise<void> {
  const store = await cookies()
  if (!next) {
    store.delete(NEXT_COOKIE)
    return
  }
  store.set(NEXT_COOKIE, next, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 30 * 60,
    path: '/',
  })
}

/** Page retenue, revalidée : un cookie se modifie aussi facilement qu'une URL. */
export async function recallNext(): Promise<Route | null> {
  return safeNextPath((await cookies()).get(NEXT_COOKIE)?.value)
}
