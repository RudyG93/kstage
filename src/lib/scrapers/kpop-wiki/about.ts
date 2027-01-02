import { normalize } from '@/lib/scrapers/group-match'
import type { ServiceClient } from '@/lib/supabase/service'
import type { Json } from '@/types/database'
import { newAccounts, type CheckAccount } from './accounts'
import { parseAgency, parseFandom } from './profile'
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
  // Une personne a les deux : `label` est sa maison de disques, souvent japonaise.
  const raw = infoboxField(wikitext, 'agency') ?? infoboxField(wikitext, 'label') ?? ''
  // Une fiche illisible n'efface rien ; une fiche qui n'a que d'anciennes agences, si.
  if (parseAgency(raw, true) === null) return undefined
  const current = parseAgency(raw, isOver)
  // « Label VSM Entertainment » : deux noms collés, du temps où on lisait mal la fiche.
  const isSplit = (current ?? '').split(' · ').length === (agency ?? '').split(' · ').length
  return isSplit && sameLetters(current, agency) ? undefined : current
}

function newFandom({ wikitext, fandom_name }: KnownArtist): string | null {
  const fandom = parseFandom(infoboxField(wikitext, 'fandom') ?? '')
  if (!fandom) return null
  const isNews = !fandom_name || (fandom.isSure && !sameLetters(fandom.name, fandom_name))
  return isNews ? fandom.name : null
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
  check: CheckAccount,
): Promise<AboutSummary> {
  const summary = structuredClone(NOTHING_NEW)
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
