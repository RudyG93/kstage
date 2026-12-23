import type { Route } from 'next'

// Pages où renvoyer quelqu'un qui vient de se connecter n'a pas de sens.
const NOT_A_DESTINATION = /^\/(login|signup|reset-password|onboarding|auth|api)(\/|$)/

/**
 * Valide un `?next=` : la page où revenir après la connexion.
 *
 * La valeur vient de l'URL, donc de n'importe qui. Sans contrôle,
 * `/login?next=https://faux-kstage.com` enverrait un utilisateur fraîchement
 * connecté sur un site piégé (faille « open redirect »). On fait lire la valeur
 * par `new URL`, comme le ferait un navigateur, et on n'accepte que les chemins
 * qui restent sur le site : `//evil.com` et `/\evil.com` en sortent.
 */
export function safeNextPath(value: unknown): Route | null {
  if (typeof value !== 'string' || !value.startsWith('/')) return null
  const origin = 'http://kstage.internal'
  if (!URL.canParse(value, origin)) return null
  const url = new URL(value, origin)
  if (url.origin !== origin || url.pathname.startsWith('//')) return null
  if (url.pathname === '/' || NOT_A_DESTINATION.test(url.pathname)) return null
  return (url.pathname + url.search) as Route
}

/** Ajoute `?next=` à un lien de connexion, si la page de retour est valable. */
export function withNext(href: '/login' | '/signup', next: string | null | undefined): Route {
  const safe = safeNextPath(next)
  return (safe ? `${href}?next=${encodeURIComponent(safe)}` : href) as Route
}
