import { createStatelessClient } from './stateless'

/**
 * Client « visiteur », sans cookies : il ne lit que ce que tout le monde voit.
 * C'est le seul utilisable dans `unstable_cache`, qui interdit les cookies — un
 * résultat gardé en cache et partagé ne doit dépendre de personne.
 */
export const createPublicClient = () =>
  createStatelessClient(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
