// Fetch partagé via r.jina.ai (« réduction du SPOF Jina »).
// Un fallback fetch-direct est inviable : les 5 parsers consomment le MARKDOWN
// Jina (réécrire 5 parsers HTML/JS ne réduit pas le risque, il le déplace).
// Réduction MINIMALE honnête :
//   - timeout explicite (AbortController) — un Jina qui pend ne bloque plus
//     le run entier jusqu'au timeout Vercel ;
//   - 1 retry avec backoff court — absorbe les 429/5xx transitoires ;
//   - clé API OPTIONNELLE (env JINA_API_KEY) — le tier payant a un rate-limit
//     et une fiabilité supérieurs ; zéro coût si absente ;
//   - erreurs préfixées `jina:` — scrape_log/monitor distinguent « Jina down »
//     de « site source down ». La panne totale est déjà détectée (0 lineup →
//     error → run GH rouge → email).

import { USER_AGENT } from '@/lib/user-agent'

const DEFAULT_TIMEOUT_MS = 25_000
const RETRY_BACKOFF_MS = 3_000

const ENTITIES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&amp;': '&' }

/**
 * Le texte tel que la page l'affiche. Depuis le 29 décembre 2026, Jina protège les signes du
 * Markdown : « [975회] » arrive en « \[975회\] », et « <<뮤직뱅크 » en « &lt;&lt;뮤직뱅크 ».
 * Plus aucune date n'était reconnue chez MBC.
 */
export function unescapeMarkdown(text: string): string {
  return text
    .replace(/\\([\\`*_{}[\]()#+\-.!|<>~])/g, '$1')
    .replace(/&(?:lt|gt|amp);/g, (entity) => ENTITIES[entity])
}

export async function fetchViaJina(
  url: string,
  opts: { timeoutMs?: number } = {},
): Promise<string> {
  const jinaUrl = `https://r.jina.ai/${url}`
  const headers: Record<string, string> = {
    'user-agent': USER_AGENT,
  }
  if (process.env.JINA_API_KEY) headers.authorization = `Bearer ${process.env.JINA_API_KEY}`

  let lastError: unknown
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, RETRY_BACKOFF_MS))
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? DEFAULT_TIMEOUT_MS)
    try {
      const res = await fetch(jinaUrl, { headers, signal: controller.signal })
      if (!res.ok) {
        lastError = new Error(`jina: HTTP ${res.status} pour ${url}`)
        continue
      }
      return unescapeMarkdown(await res.text())
    } catch (err) {
      lastError = new Error(
        `jina: ${err instanceof Error && err.name === 'AbortError' ? `timeout ${opts.timeoutMs ?? DEFAULT_TIMEOUT_MS}ms` : String(err)} pour ${url}`,
      )
    } finally {
      clearTimeout(timer)
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`jina: échec pour ${url}`)
}
