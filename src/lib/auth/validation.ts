// Validation des identifiants — logique pure (testée en Vitest), sans appel Supabase.

import { normalizeUsername } from '@/lib/profiles/validation'
import type { PlainMessage } from '@/lib/i18n/translate'

/**
 * Longueur seule, sans majuscule ni chiffre obligatoires : c'est ce que demande le
 * NIST (SP 800-63B-4) pour un compte protégé par un seul mot de passe. Ces règles
 * poussaient à écrire « Motdepasse1 ». ⚠️ Garder la même valeur dans Supabase :
 * Authentication → Sign In / Providers → Email.
 */
export const PASSWORD_MIN = 15

// Nombre de cases de l'OTP (§1.2). DOIT correspondre au réglage Supabase
// « Authentication → Email → Email OTP Length ». Si ce réglage change, ajuster
// ici (les deux doivent rester alignés, sinon la vérification échoue).
export const OTP_LENGTH = 6

/** Login : format email minimal + password non vide. */
export function validateCredentials(email: string, password: string): PlainMessage | null {
  if (!email.includes('@')) return 'Enter a valid email address.'
  if (!password) return 'Enter your password.'
  return null
}

/** Règles de force du mot de passe (signup, reset, change). */
export function validatePassword(password: string): PlainMessage | null {
  if (password.length < PASSWORD_MIN) {
    return `Password must be at least ${PASSWORD_MIN} characters.`
  }
  return null
}

export interface SignupInput {
  email: string
  username: string
  password: string
}

/** Valide un formulaire d'inscription complet. Renvoie le username normalisé. */
export function validateSignup(input: SignupInput): { error: PlainMessage } | { username: string } {
  if (!input.email.includes('@')) return { error: 'Enter a valid email address.' }

  const uname = normalizeUsername(input.username)
  if ('error' in uname) return uname

  const pwError = validatePassword(input.password)
  if (pwError) return { error: pwError }

  return { username: uname.value }
}
