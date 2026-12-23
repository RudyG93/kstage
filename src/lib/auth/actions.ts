'use server'

import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { sendWelcomeEmail } from '@/lib/email/resend'
import { trackEvent } from '@/lib/analytics/track'
import { validateSignup, validatePassword } from './validation'
import { claimGuestFollows } from '@/lib/follows/guest'
import { isLeakedPassword } from './leaked-password'
import { rememberNext } from './next-cookie'
import { safeNextPath } from './next-path'
import { createServiceClient } from '@/lib/supabase/service'
import type { PlainMessage } from '@/lib/i18n/translate'
import { getT } from '@/lib/i18n/server'

// Cookie analytics first-party posé par /api/e (id anonyme opaque) : permet de
// relier le clic CTA anonyme au signup du même navigateur. Absent = null.
async function analyticsAnonId(): Promise<string | null> {
  return (await cookies()).get('kstage_aid')?.value ?? null
}

/** Règles de longueur, puis recherche dans les fuites connues. `null` = accepté. */
async function newPasswordError(password: string): Promise<PlainMessage | null> {
  const invalid = validatePassword(password)
  if (invalid) return invalid
  if (await isLeakedPassword(password)) {
    return 'This password has appeared in a data breach. Please choose a different one.'
  }
  return null
}

export type AuthState = { error: PlainMessage } | null
/**
 * Connexion et inscription : React vide un formulaire dès que son action se
 * termine, même sur une erreur. On renvoie donc ce qui avait été saisi — jamais
 * le mot de passe — pour ne pas faire tout retaper.
 */
export type AuthFormState = {
  error: PlainMessage
  values: { email: string; username?: string }
} | null
// Pour les actions qui restent sur la même page au succès (pas de redirect).
export type AuthResult = { error: PlainMessage } | { ok: true } | null

// Longueur de l'OTP = réglage Supabase (6 à 10) ; on reste agnostique pour ne
// pas casser si "Email OTP Length" change (8 en prod).
const OTP_RE = /^\d{6,10}$/

export async function signIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const identifier = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const refuse = (error: PlainMessage): AuthFormState => ({ error, values: { email: identifier } })
  if (!identifier || !password) return refuse('Enter your email/username and password.')

  // Email = contient '@'. Sinon username → on résout l'email via service-role
  // (profiles.username citext, puis getUserById). Lookup server-only : pas de
  // fuite username→email côté client.
  let email = identifier
  if (!identifier.includes('@')) {
    const admin = createServiceClient()
    const { data: profile } = await admin
      .from('profiles')
      .select('id')
      .eq('username', identifier)
      .maybeSingle()
    if (!profile) return refuse('Invalid email/username or password.')
    const { data: userRes, error: adminErr } = await admin.auth.admin.getUserById(profile.id)
    if (adminErr || !userRes.user?.email) return refuse('Invalid email/username or password.')
    email = userRes.user.email
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) return refuse('Invalid email/username or password.')
  await claimGuestFollows(supabase, data.user.id)

  redirect(safeNextPath(formData.get('next')) ?? '/')
}

export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const typedUsername = String(formData.get('username') ?? '')
  const refuse = (error: PlainMessage): AuthFormState => ({
    error,
    values: { email, username: typedUsername },
  })

  const valid = validateSignup({ email, username: typedUsername, password })
  if ('error' in valid) return refuse(valid.error)
  const { username } = valid
  const passwordError = await newPasswordError(password)
  if (passwordError) return refuse(passwordError)

  const supabase = await createClient()

  // Pré-check de disponibilité du username (citext = insensible à la casse).
  // La contrainte unique reste le garde-fou anti-race ; ce check ne sert qu'au
  // message d'erreur clair avant de créer le compte.
  const { data: taken } = await supabase
    .from('profiles')
    .select('id')
    .eq('username', username)
    .maybeSingle()
  if (taken) return refuse('That username is already taken.')

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    // `username` alimente le trigger handle_new_user (→ profiles.username) ;
    // `display_name` rend le pseudo visible dans le dashboard Supabase Auth.
    options: { data: { username, display_name: username } },
  })
  // Seul motif qu'on détaille : il parle du mot de passe, pas du compte.
  if (error?.code === 'weak_password')
    return refuse('This password is too weak. Please choose a longer one.')
  // Message générique : pas de fuite « email déjà utilisé » (anti-énumération).
  if (error) return refuse('Could not create the account. Try a different email or username.')

  await trackEvent('signup_started', { anonId: await analyticsAnonId() })
  const next = safeNextPath(formData.get('next'))

  // Confirm email OFF → session déjà ouverte. ON → vérification par code OTP.
  if (data.session) {
    await trackEvent('signup_completed', {
      userId: data.session.user.id,
      anonId: await analyticsAnonId(),
    })
    await claimGuestFollows(supabase, data.session.user.id)
    redirect(next ?? '/')
  }
  await rememberNext(next)
  redirect(`/signup/verify?email=${encodeURIComponent(email)}`)
}

export async function verifySignupOtp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  // Supabase stocke l'email en minuscules ; on aligne pour éviter tout mismatch.
  const email = String(formData.get('email') ?? '')
    .trim()
    .toLowerCase()
  const token = String(formData.get('token') ?? '').trim()
  if (!OTP_RE.test(token)) return { error: 'Enter the code from the email.' }

  const supabase = await createClient()
  // Saisie d'un code ({{ .Token }}) → type 'email' (le 'signup' est réservé au
  // flux par lien token_hash). Cf. doc Supabase Email Templates.
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' })
  if (error) return { error: 'Invalid or expired code.' }
  if (data.user) await claimGuestFollows(supabase, data.user.id)

  // Mail de bienvenue (§1.5) — best-effort : un échec d'envoi ne doit jamais
  // empêcher la finalisation de l'inscription. verifyOtp a ouvert la session,
  // donc getUser() retourne le compte fraîchement confirmé.
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user?.email) {
      const username = (user.user_metadata?.username as string | undefined) ?? null
      await sendWelcomeEmail(user.email, username, await getT())
    }
    if (user) {
      await trackEvent('signup_completed', { userId: user.id, anonId: await analyticsAnonId() })
    }
  } catch (e) {
    console.error('[welcome-email]', e)
  }

  // Onboarding « follow d'abord » à la 1ʳᵉ connexion (anti-vide).
  redirect('/onboarding')
}

export async function resendSignupOtp(
  email: string,
): Promise<{ error: PlainMessage } | { ok: true }> {
  const supabase = await createClient()
  const { error } = await supabase.auth.resend({ type: 'signup', email })
  if (error) return { error: 'Could not resend the code.' }
  return { ok: true }
}

/**
 * Changer de mot de passe déconnecte tous les AUTRES appareils : si quelqu'un
 * était entré dans le compte, il en sort. Best-effort — le nouveau mot de passe
 * est déjà enregistré, un échec ici ne doit pas faire croire le contraire.
 */
async function signOutOtherDevices(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { error } = await supabase.auth.signOut({ scope: 'others' })
  if (error) console.error('[auth] sign out others', error.message)
}

export async function requestPasswordReset(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = String(formData.get('email') ?? '')
    .trim()
    .toLowerCase()
  if (!email.includes('@')) return { error: 'Enter a valid email address.' }

  const supabase = await createClient()
  // Résultat ignoré : on redirige toujours vers la page de saisie du code,
  // qu'un compte existe ou non (anti-énumération).
  await supabase.auth.resetPasswordForEmail(email)
  redirect(`/reset-password/verify?email=${encodeURIComponent(email)}`)
}

export async function resetPassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get('email') ?? '')
    .trim()
    .toLowerCase()
  const token = String(formData.get('token') ?? '').trim()
  if (!OTP_RE.test(token)) return { error: 'Enter the code from the email.' }

  // Avant le code : il ne sert qu'une fois, un mot de passe refusé le gâcherait.
  const password = String(formData.get('password') ?? '')
  const pwError = await newPasswordError(password)
  if (pwError) return { error: pwError }

  const supabase = await createClient()
  // verifyOtp 'recovery' ouvre une session de récupération, puis updateUser
  // applique le nouveau mot de passe.
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'recovery' })
  if (error) return { error: 'Invalid or expired code.' }
  const { error: upErr } = await supabase.auth.updateUser({ password })
  if (upErr) return { error: 'Could not update the password.' }
  await signOutOtherDevices(supabase)

  redirect('/')
}

export async function resendRecoveryOtp(
  email: string,
): Promise<{ error: PlainMessage } | { ok: true }> {
  const supabase = await createClient()
  const { error } = await supabase.auth.resetPasswordForEmail(email)
  if (error) return { error: 'Could not resend the code.' }
  return { ok: true }
}

export async function updatePassword(_prev: AuthResult, formData: FormData): Promise<AuthResult> {
  const current = String(formData.get('current') ?? '')
  const password = String(formData.get('password') ?? '')

  const pwError = await newPasswordError(password)
  if (pwError) return { error: pwError }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email) redirect('/login')

  // Ré-authentification : on confirme l'identité avec le mot de passe actuel
  // avant d'autoriser le changement.
  const { error: reauthErr } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: current,
  })
  if (reauthErr) return { error: 'Current password is incorrect.' }

  const { error } = await supabase.auth.updateUser({ password })
  if (error) return { error: 'Could not update the password.' }
  await signOutOtherDevices(supabase)

  return { ok: true }
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/')
}
