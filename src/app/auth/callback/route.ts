import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'
import { recallNext } from '@/lib/auth/next-cookie'
import { trackEvent } from '@/lib/analytics/track'
import { claimGuestFollows } from '@/lib/follows/guest'
import { createClient } from '@/lib/supabase/server'

/**
 * Étape 2 de la connexion OAuth : le service renvoie ici avec un `code` à usage
 * unique, qu'on échange contre une session (posée en cookies).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  // Refus sur l'écran du service : ce n'est pas une panne, message neutre.
  if (searchParams.get('error') === 'access_denied') redirect('/login?error=cancelled')

  const code = searchParams.get('code')
  if (!code) redirect('/login?error=oauth')

  const supabase = await createClient()
  const { data, error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) {
    console.error('[oauth-callback]', error.message)
    redirect('/login?error=oauth')
  }

  await claimGuestFollows(supabase, data.user.id)

  const { data: profile } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', data.user.id)
    .maybeSingle()
  if (profile?.username) redirect((await recallNext()) ?? '/')

  // Pas de pseudo = compte tout neuf : on ne reprend PAS le nom fourni par le
  // service (souvent le vrai nom), /onboarding le demande.
  const anonId = (await cookies()).get('kstage_aid')?.value ?? null
  await trackEvent('signup_completed', { userId: data.user.id, anonId })
  redirect('/onboarding')
}
