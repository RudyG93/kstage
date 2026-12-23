import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

/**
 * Client « service role » : il CONTOURNE la RLS et voit toute la base.
 * Serveur uniquement (crons, admin, analytics). Pour agir au nom de
 * l'utilisateur connecté, utiliser `createClient` de `./server`.
 */
export function createServiceClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )
}

export type ServiceClient = ReturnType<typeof createServiceClient>
