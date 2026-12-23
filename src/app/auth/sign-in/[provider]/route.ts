import type { Route } from 'next'
import { redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'
import { rememberNext } from '@/lib/auth/next-cookie'
import { safeNextPath } from '@/lib/auth/next-path'
import { isOAuthProvider } from '@/lib/auth/providers'
import { createClient } from '@/lib/supabase/server'

/**
 * Étape 1 de la connexion OAuth : fabrique l'URL du service (Google…) et y
 * envoie le navigateur. Le retour se fait sur /auth/callback.
 *
 * Route GET plutôt que Server Action : un formulaire soumis AVANT hydratation
 * partirait en POST natif puis serait redirigé hors du site, ce que la CSP
 * (`form-action 'self'`) bloque. Un simple lien marche dans tous les cas.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ provider: string }> },
) {
  const { provider } = await params
  if (!isOAuthProvider(provider)) redirect('/login?error=oauth')

  await rememberNext(safeNextPath(request.nextUrl.searchParams.get('next')))

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    // Origine courante : marche en prod, en preview Vercel et en local, à
    // condition que l'URL soit autorisée côté Supabase (Redirect URLs).
    options: { redirectTo: `${request.nextUrl.origin}/auth/callback` },
  })
  if (error || !data.url) redirect('/login?error=oauth')

  redirect(data.url as Route)
}
