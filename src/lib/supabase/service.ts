import { createStatelessClient } from './stateless'

/**
 * Client « service role » : il CONTOURNE la RLS et voit toute la base.
 * Serveur uniquement (crons, admin, analytics). Pour agir au nom de
 * l'utilisateur connecté, utiliser `createClient` de `./server`.
 */
export const createServiceClient = () =>
  createStatelessClient(process.env.SUPABASE_SERVICE_ROLE_KEY!)

export type ServiceClient = ReturnType<typeof createServiceClient>
