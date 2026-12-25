import { unstable_cache } from 'next/cache'

/**
 * Un résultat partagé par tous les visiteurs, et neuf à chaque mise en ligne.
 *
 * Vercel garde ces caches d'un déploiement à l'autre. Une colonne ajoutée à une
 * requête manquait donc dans les résultats d'avant, jusqu'à une heure : les
 * artistes discrets sont restés dans l'annuaire après leur retrait (2026-12-25).
 */
const DEPLOYMENT = process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? 'local'

export const sharedCache: typeof unstable_cache = (load, keyParts, options) =>
  unstable_cache(load, [...(keyParts ?? []), DEPLOYMENT], options)
