import { createStatelessClient } from './stateless'
import { steadyFetch } from './steady-fetch'

/** Ce qu'un robot écrit dans son journal. */
export interface Traffic {
  requests: number
  /** Avant compression : ce qui voyage en est le cinquième. */
  megabytes: number
  /** Temps de calcul. Vercel en offre quatre heures par mois, puis met le site en pause. */
  cpuSeconds: number
}

const counters = new WeakMap<object, { requests: number; bytes: number; cpu: NodeJS.CpuUsage }>()

/**
 * Client « service role » : il CONTOURNE la RLS et voit toute la base.
 * Serveur uniquement (crons, admin, analytics). Pour agir au nom de
 * l'utilisateur connecté, utiliser `createClient` de `./server`.
 *
 * Il compte ce qu'il lit : chaque robot l'écrit dans son journal, et le contrôle `heavy_robots` le
 * relit. L'offre gratuite a une limite par mois, que rien d'autre ne montre d'ici.
 */
export function createServiceClient() {
  const count = { requests: 0, bytes: 0, cpu: process.cpuUsage() }
  const client = createStatelessClient(
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    async (input, init) => {
      const response = await steadyFetch(input, init)
      const body = await response.arrayBuffer()
      count.requests++
      count.bytes += body.byteLength
      // Un 204 n'a pas le droit d'avoir un corps, même vide.
      return new Response(body.byteLength > 0 ? body : null, response)
    },
  )
  counters.set(client, count)
  return client
}

export type ServiceClient = ReturnType<typeof createServiceClient>

/** Ce que ce client a lu, et ce que le robot a calculé, depuis sa création. */
export function trafficSoFar(client: ServiceClient): Traffic | null {
  const count = counters.get(client)
  if (!count) return null
  const { user, system } = process.cpuUsage(count.cpu)
  return {
    requests: count.requests,
    megabytes: Math.round(count.bytes / 1e5) / 10,
    cpuSeconds: Math.round((user + system) / 1e5) / 10,
  }
}
