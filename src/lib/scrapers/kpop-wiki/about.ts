import { normalize } from '@/lib/scrapers/group-match'
import type { ServiceClient } from '@/lib/supabase/service'
import { USER_AGENT } from '@/lib/user-agent'
import type { Json } from '@/types/database'
import { accountId, parseAccounts, parseAgency, parseFandom } from './profile'
import { infoboxField, parseWikiDates, stripMarkup } from './wikitext'

/**
 * Ce qu'une fiche dit de l'artiste lui-même, relu chaque jour : son agence, le nom de ses fans, ses
 * comptes, ses débuts. L'agence n'était lue que le jour de l'ajout : THE BOYZ, VIVIZ et Xiumin
 * gardaient celle qu'ils avaient quittée, IU et Jennie n'en avaient pas (2027-01-02).
 */

export interface KnownArtist {
  id: string
  name: string
  agency: string | null
  fandom_name: string | null
  links: Json
  debut_date: string | null
  wikitext: string
  isOver: boolean
}

/** Une date à nous, et celle du wiki. */
export interface DisputedDate {
  id: string
  name: string
  wiki: string
}

export interface AboutSummary {
  /** « THE BOYZ : ONE HUNDRED → 78 RECORDS ». */
  agencies: string[]
  /** « TWS : 42 ». */
  fandoms: string[]
  /** « fromis_9 : instagram, twitter ». */
  accounts: string[]
  disputedDebuts: DisputedDate[]
}
export const NOTHING_NEW: AboutSummary = {
  agencies: [],
  fandoms: [],
  accounts: [],
  disputedDebuts: [],
}

/** « Tamago Production », « Company » mal tapé « Comapny » : les mêmes lettres, le même nom. */
const sameLetters = (a: string | null, b: string | null) =>
  [...normalize(a ?? '')].sort().join('') === [...normalize(b ?? '')].sort().join('')

/** Sa nouvelle agence, `null` s'il n'en a plus, `undefined` si rien n'a changé. */
function newAgency({ wikitext, agency, isOver }: KnownArtist): string | null | undefined {
  const raw = infoboxField(wikitext, 'label') ?? infoboxField(wikitext, 'agency') ?? ''
  // Une fiche illisible n'efface rien ; une fiche qui n'a que d'anciennes agences, si.
  if (parseAgency(raw, true) === null) return undefined
  const current = parseAgency(raw, isOver)
  return sameLetters(current, agency) ? undefined : current
}

function newFandom({ wikitext, fandom_name }: KnownArtist): string | null {
  const fandom = parseFandom(infoboxField(wikitext, 'fandom') ?? '')
  if (!fandom) return null
  const isNews = !fandom_name || (fandom.isSure && !sameLetters(fandom.name, fandom_name))
  return isNews ? fandom.name : null
}

/** TikTok et SoundCloud disent si un compte existe. */
const ASK: Record<string, { address: string; gone: number }> = {
  tiktok: { address: 'https://www.tiktok.com/oembed?url=', gone: 400 },
  soundcloud: { address: 'https://soundcloud.com/oembed?format=json&url=', gone: 404 },
}

type Presence = 'there' | 'gone' | 'later'

/** Les autres sites ne disent rien : on croit le wiki. */
function accountChecker() {
  const answered = new Set<string>()
  const silent = new Set<string>()
  // Un site qui répondait et se tait en a assez de nos questions : la suite attend demain. S'il n'a
  // jamais répondu, on croit le wiki.
  const without = (site: string): Presence => (answered.has(site) ? 'later' : 'there')

  return async (site: string, url: string): Promise<Presence> => {
    const ask = ASK[site]
    if (!ask || silent.has(site)) return without(site)
    const response = await fetch(ask.address + encodeURIComponent(url), {
      headers: { 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(5000),
    }).catch(() => null)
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
async function newAccounts(
  { wikitext, links }: KnownArtist,
  hasMoved: boolean,
  check: (site: string, url: string) => Promise<Presence>,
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

/** La veille d'un grand jour compte encore : ONF fête le 2 août, le wiki dit le 3. */
const DEBUT_DAY_MS = 86_400_000

/** La date du wiki, si aucune des siennes n'est la nôtre : Red Velvet, 27 juillet au lieu du 1er août. */
function otherDebut({ wikitext, debut_date }: KnownArtist): string | null {
  const dates = parseWikiDates(stripMarkup(infoboxField(wikitext, 'debut') ?? ''))
  if (!debut_date || dates.length === 0) return null
  const isOurs = (date: string) =>
    Math.abs(Date.parse(date) - Date.parse(debut_date)) <= DEBUT_DAY_MS
  return dates.some(isOurs) ? null : dates[0]
}

export async function refreshAbout(
  supabase: ServiceClient,
  artists: readonly KnownArtist[],
): Promise<AboutSummary> {
  const summary = structuredClone(NOTHING_NEW)
  const check = accountChecker()
  for (const artist of artists) {
    const { id, name } = artist
    const wiki = otherDebut(artist)
    if (wiki) summary.disputedDebuts.push({ id, name, wiki })

    const agency = newAgency(artist)
    const fandom = newFandom(artist)
    const accounts = await newAccounts(
      artist,
      agency !== undefined && artist.agency !== null,
      check,
    )
    if (agency === undefined && !fandom && accounts.length === 0) continue
    const { error } = await supabase
      .from('groups')
      .update({
        ...(agency !== undefined && { agency }),
        ...(fandom && { fandom_name: fandom }),
        ...(accounts.length > 0 && {
          links: { ...(artist.links as Record<string, string>), ...Object.fromEntries(accounts) },
        }),
      })
      .eq('id', id)
    if (error) throw new Error(`${name} : ${error.message}`)
    if (agency !== undefined)
      summary.agencies.push(`${name} : ${artist.agency ?? '—'} → ${agency ?? '—'}`)
    if (fandom) summary.fandoms.push(`${name} : ${fandom}`)
    if (accounts.length > 0)
      summary.accounts.push(`${name} : ${accounts.map(([site]) => site).join(', ')}`)
  }
  return summary
}
