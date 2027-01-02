import { findChannel } from '@/lib/scrapers/youtube'
import { USER_AGENT } from '@/lib/user-agent'
import type { Json } from '@/types/database'
import { accountId, parseAccounts } from './profile'
import { infoboxField } from './wikitext'

/** TikTok et SoundCloud disent si un compte existe. */
const ASK: Record<string, { address: string; gone: number }> = {
  tiktok: { address: 'https://www.tiktok.com/oembed?url=', gone: 400 },
  soundcloud: { address: 'https://soundcloud.com/oembed?format=json&url=', gone: 404 },
}

type Presence = 'there' | 'gone' | 'later'

/** YouTube le dit aussi, à qui a une clé : celle de FIESTAR, sur le wiki, n'existe pas. */
async function askYouTube(url: string): Promise<Presence> {
  const key = process.env.YOUTUBE_API_KEY
  if (!key) return 'there'
  return findChannel(url, key).then(
    (found) => (found ? 'there' : 'gone'),
    () => 'later',
  )
}

export type CheckAccount = (site: string, url: string) => Promise<Presence>

/** Le temps passé à attendre ces réponses : le robot a cinq minutes pour tout faire. */
const PATIENCE_MS = 60_000

/** Les autres sites ne disent rien : on croit le wiki. */
export function accountChecker(): CheckAccount {
  const answered = new Set<string>()
  const silent = new Set<string>()
  let waited = 0
  // Un site qui répondait et se tait en a assez de nos questions : la suite attend demain. S'il n'a
  // jamais répondu, on croit le wiki.
  const without = (site: string): Presence => (answered.has(site) ? 'later' : 'there')

  return async (site, url) => {
    if (site === 'youtube') return askYouTube(url)
    const ask = ASK[site]
    if (!ask || silent.has(site)) return without(site)
    if (waited >= PATIENCE_MS) return 'later'
    const askedAt = Date.now()
    const response = await fetch(ask.address + encodeURIComponent(url), {
      headers: { 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(5000),
    }).catch(() => null)
    waited += Date.now() - askedAt
    if (!response?.ok && response?.status !== ask.gone) {
      silent.add(site)
      return without(site)
    }
    answered.add(site)
    return response.ok ? 'there' : 'gone'
  }
}

type Links = Record<string, string | undefined>

/**
 * Les comptes que nous n'avons pas, et le japonais quand il y en a un pour tout le monde. Avec
 * l'agence, les comptes changent aussi, et l'ancien nom est vite repris : celui de THE BOYZ menait à
 * un compte de fan, celui de GIRLSET à un chat.
 *
 * Sans changement d'agence, un compte que la fiche ne cite pas reste : sur dix désaccords chez
 * TikTok, c'est quatre fois le wiki qui se trompait. Il ne part que si le site dit qu'il n'existe
 * plus. YouTube s'écrit de deux façons, on ne fait que l'ajouter.
 */
export async function newAccounts(
  { wikitext, links }: { wikitext: string; links: Json },
  hasMoved: boolean,
  check: CheckAccount,
): Promise<[site: string, url: string][]> {
  const news: [string, string][] = []
  for (const [site, account] of parseAccounts(infoboxField(wikitext, 'sns') ?? '')) {
    const ours = (links as Links | null)?.[site]
    if (ours && URL.canParse(ours)) {
      const id = accountId(ours)
      if (site === 'youtube' || account.ids.includes(id) || id === accountId(account.url)) continue
      const isHis = !account.others.includes(id) && !hasMoved
      if (isHis && (await check(site, ours)) !== 'gone') continue
    }
    if ((await check(site, account.url)) === 'there') news.push([site, account.url])
  }
  return news
}
