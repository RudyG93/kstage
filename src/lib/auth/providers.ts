import type { Provider } from '@supabase/supabase-js'

// Connexion par service externe (OAuth). Ajouter un service = une ligne ici +
// son logo dans components/auth/provider-buttons.tsx + l'activer dans le
// dashboard Supabase (Authentication → Sign In / Providers).
export const OAUTH_PROVIDERS = [
  { id: 'google', label: 'Google' },
  { id: 'discord', label: 'Discord' },
  { id: 'x', label: 'X' },
] as const satisfies readonly { id: Provider; label: string }[]

export type OAuthProviderId = (typeof OAUTH_PROVIDERS)[number]['id']

export function isOAuthProvider(value: string): value is OAuthProviderId {
  return OAUTH_PROVIDERS.some((p) => p.id === value)
}

/** Garde, dans l'ordre d'affichage, les services que Supabase déclare actifs. */
export function pickEnabledProviders(settings: unknown) {
  const external = (settings as { external?: Record<string, unknown> } | null)?.external
  return OAUTH_PROVIDERS.filter((p) => external?.[p.id] === true)
}

/**
 * Services réellement activés, lus sur l'endpoint PUBLIC de Supabase Auth.
 * Un bouton n'apparaît donc que s'il fonctionne : pas de variable
 * d'environnement à tenir synchronisée avec le dashboard. En cas d'échec, on
 * n'affiche aucun bouton — le formulaire email reste disponible.
 */
export async function getEnabledProviders() {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
      next: { revalidate: 300 },
    })
    if (!res.ok) return []
    return pickEnabledProviders(await res.json())
  } catch {
    return []
  }
}
