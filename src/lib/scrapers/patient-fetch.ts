import { USER_AGENT } from '@/lib/user-agent'

const AGAIN_AFTER_MS = [2_000, 10_000]
const STAYS_DOWN_MS = 10 * 60_000
/** Une page introuvable le restera ; un serveur débordé, non. */
const isPassing = (status: number) => status === 429 || status >= 500

const gaveUpAt = new Map<string, number>()

/**
 * Lire une page d'un autre site, sans renoncer au premier accroc. Le robot des sorties lit une
 * quarantaine de pages du wiki : une seule a dépassé vingt secondes, et aucune des 560 sorties
 * n'est entrée (2027-01-02).
 *
 * Trois essais. Un site qui les a tous ratés n'en a plus qu'un par page : un robot qui en lit
 * vingt ne doit pas y passer ses cinq minutes.
 */
export async function patientFetch(
  url: string,
  { headers, timeoutMs = 20_000 }: { headers?: Record<string, string>; timeoutMs?: number } = {},
): Promise<Response> {
  const { host } = new URL(url)
  const isDown = Date.now() - (gaveUpAt.get(host) ?? 0) < STAYS_DOWN_MS
  const waits = isDown ? [] : AGAIN_AFTER_MS
  for (let attempt = 0; ; attempt++) {
    const isLast = attempt === waits.length
    try {
      const res = await fetch(url, {
        headers: { ...headers, 'user-agent': USER_AGENT },
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (res.ok) {
        // Lue ici en entier : coupée en chemin, elle se redemande aussi.
        const whole = new Response(await res.arrayBuffer(), res)
        gaveUpAt.delete(host)
        return whole
      }
      if (!isPassing(res.status)) return res
      if (isLast) {
        gaveUpAt.set(host, Date.now())
        return res
      }
    } catch (error) {
      if (isLast) {
        gaveUpAt.set(host, Date.now())
        throw error
      }
    }
    await new Promise((resolve) => setTimeout(resolve, waits[attempt]))
  }
}
