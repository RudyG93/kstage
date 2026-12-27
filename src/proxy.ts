import type { NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'

// Renouvelle la session d'un visiteur connecté, une fois par heure, avant que la page se
// calcule. Ce fichier doit rester À CÔTÉ de `app` : à la racine du dépôt, Next ne le lit
// pas et ne dit rien. Il n'a pas tourné de mai au 2026-12-27 : une seule page renouvelait
// la session jusqu'à 89 fois, sans jamais la rendre au navigateur.
export async function proxy(request: NextRequest) {
  return await updateSession(request)
}

// Seulement avec un cookie de session (coupé en morceaux `.0`, `.1` s'il est long) : sans
// compte, la page part du cache sans passer par ici. Next exige des valeurs écrites en
// toutes lettres.
export const config = {
  matcher: [
    {
      source: '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
      has: [{ type: 'cookie', key: 'sb-lgewrmrbksgtjmzzebhz-auth-token' }],
    },
    {
      source: '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
      has: [{ type: 'cookie', key: 'sb-lgewrmrbksgtjmzzebhz-auth-token.0' }],
    },
  ],
}
