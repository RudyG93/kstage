import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { steadyFetch } from './steady-fetch'

/**
 * Un client sans session : personne à reconnaître, aucun jeton à renouveler.
 *
 * Par défaut, Supabase vérifie le jeton toutes les trente secondes, et hors d'un navigateur cette
 * minuterie ne s'arrête jamais. Chaque page en laissait six derrière elle, avec tout ce qu'elle avait
 * lu : le serveur tenait encore 1,9 Go une fois le site parcouru (2027-01-02).
 */
export const createStatelessClient = (key: string, request: typeof fetch = steadyFetch) =>
  createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { fetch: request },
  })
