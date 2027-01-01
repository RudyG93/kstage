'use server'

import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { isLocale, LOCALE_COOKIE } from './config'
import { getLocale } from './server'

const ONE_YEAR = 365 * 24 * 60 * 60

/** Choix fait dans le header : ce navigateur, et le compte s'il y en a un. */
export async function setLocale(formData: FormData): Promise<void> {
  const locale = formData.get('locale')
  if (!isLocale(locale)) return
  const store = await cookies()
  store.set(LOCALE_COOKIE, locale, { path: '/', maxAge: ONE_YEAR, sameSite: 'lax' })
  await saveLocaleToAccount(locale)
}

/**
 * Les notifications et le calendrier abonné partent sans navigateur : ils lisent
 * la langue du compte. On la note quand on les active.
 */
export async function rememberLocale(): Promise<void> {
  await saveLocaleToAccount(await getLocale())
}

async function saveLocaleToAccount(locale: string): Promise<void> {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims.sub) return
  const { error } = await supabase
    .from('account_settings')
    .upsert({ user_id: data.claims.sub, locale })
  // Confort, pas un prérequis : la langue de l'écran, elle, est déjà changée.
  if (error) console.error('[locale] account_settings', error.message)
}
