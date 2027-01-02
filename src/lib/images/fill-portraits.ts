import {
  describeFiles,
  findFreePortraits,
  groupKeys,
  mostRecent,
  portraitsOf,
  type FreeFile,
} from '@/lib/images/commons'
import { optimizeImageBuffer } from '@/lib/images/optimize'
import {
  COMMONS_KEY,
  loadRoster,
  samePerson,
  withoutOwnPortrait,
  type RosterMember,
} from '@/lib/images/portraits'
import { uploadVerified } from '@/lib/images/upload'
import { patientFetch } from '@/lib/scrapers/patient-fetch'
import type { ServiceClient } from '@/lib/supabase/service'

const BUCKET = 'member-photos'
/** Le robot a cinq minutes, et l'image de chaque artiste vient après ; le reste attend le lendemain. */
const BUDGET_MS = 170_000
/** Le plus que Wikimedia accepte d'un robot. */
const AT_ONCE = 2

export interface PortraitsSummary {
  /** Artistes sans portrait à eux au début du passage. */
  missing: number
  /** Repris de la même personne dans un autre groupe. */
  copied: number
  /** Trouvés sur Wikimedia Commons. */
  found: number
  /** Photo d'un autre retirée, faute de mieux : l'initiale s'affiche. */
  cleared: number
  failures: number
  firstError: string | null
}

/** Sous ce nombre, ce sont des photos récalcitrantes, pas une panne à signaler. */
const MIN_FAILURES_FOR_OUTAGE = 5

/** Une seule photo illisible, retentée chaque jour, ne doit pas sonner l'alerte chaque jour. */
export function portraitsBroken({ failures, found, copied }: PortraitsSummary): boolean {
  return failures >= MIN_FAILURES_FOR_OUTAGE && found + copied === 0
}

export interface PortraitPlan {
  copies: { member: RosterMember; from: RosterMember }[]
  downloads: { member: RosterMember; file: FreeFile }[]
  clears: RosterMember[]
}

/** Qui reçoit quoi. Aucune écriture : c'est ce que les tests relisent. */
export async function planPortraits(roster: readonly RosterMember[]): Promise<PortraitPlan> {
  const needy = withoutOwnPortrait(roster)
  const needyIds = new Set(needy.map((member) => member.id))
  const pictured = roster.filter((member) => member.photo_url && !needyIds.has(member.id))

  const copies: PortraitPlan['copies'] = []
  const rest: RosterMember[] = []
  for (const member of needy) {
    const from = pictured.find((other) => samePerson(other, member))
    if (from) copies.push({ member, from })
    else rest.push(member)
  }

  const portraits = await findFreePortraits(rest.flatMap((m) => groupKeys(m.groups.links)))
  const choices = rest.map((member) => {
    const keys = groupKeys(member.groups.links)
    const inGroup = portraits.filter((portrait) => keys.includes(portrait.groupKey))
    return { member, names: portraitsOf(member, inGroup) }
  })
  const files = await describeFiles([...new Set(choices.flatMap((choice) => choice.names))])

  const downloads: PortraitPlan['downloads'] = []
  const clears: RosterMember[] = []
  for (const { member, names } of choices) {
    const file = mostRecent(files, names)
    if (file) downloads.push({ member, file })
    else if (member.photo_url) clears.push(member)
  }
  // Une sous-unité que Wikidata ne connaît pas : ses membres viennent d'un groupe
  // servi dans ce même passage. Ils seront copiés demain, pas effacés aujourd'hui.
  const served = downloads.map((download) => download.member)
  return {
    copies,
    downloads,
    clears: clears.filter((member) => !served.some((other) => samePerson(other, member))),
  }
}

/**
 * Donne un portrait à ceux qui n'en ont pas, et retire celui d'un autre.
 *
 * Fandom refuse ses images à notre robot : Wikimedia Commons prend le relais, avec
 * le crédit de chaque auteur. Si Wikidata ne répond pas, l'erreur remonte et rien
 * n'est effacé.
 */
export async function fillPortraits(
  supabase: ServiceClient,
  { budgetMs = BUDGET_MS }: { budgetMs?: number } = {},
): Promise<PortraitsSummary> {
  const { copies, downloads, clears } = await planPortraits(await loadRoster(supabase))
  const summary: PortraitsSummary = {
    missing: copies.length + downloads.length + clears.length,
    copied: 0,
    found: 0,
    cleared: 0,
    failures: 0,
    firstError: null,
  }
  const save = async (id: string, photo: Photo) => {
    const { error } = await supabase
      .from('members')
      .update({ ...photo, photo_checked_at: new Date().toISOString() })
      .eq('id', id)
    if (error) throw new Error(error.message)
  }
  const attempt = async (member: RosterMember, work: () => Promise<void>) => {
    try {
      await work()
      return 1
    } catch (e) {
      summary.failures++
      summary.firstError ??= `${member.groups.slug}/${member.stage_name}: ${String(e)}`.slice(
        0,
        200,
      )
      return 0
    }
  }

  for (const { member, from } of copies)
    summary.copied += await attempt(member, () =>
      save(member.id, {
        photo_url: from.photo_url,
        photo_source_key: from.photo_source_key,
        photo_credit: from.photo_credit as Photo['photo_credit'],
      }),
    )

  // Quatre-vingts par jour : les 480 membres des artistes ajoutés le 2027-01-02 auraient attendu
  // une semaine.
  const deadline = Date.now() + budgetMs
  const waiting = downloads.values()
  // Wikimedia en a assez pour aujourd'hui : continuer a coûté 145 refus d'affilée (2027-01-02).
  let isRefused = false
  const work = async () => {
    for (const { member, file } of waiting) {
      if (isRefused || Date.now() > deadline) return
      const done = await attempt(member, async () => {
        const photo = await patientFetch(file.url)
        isRefused ||= photo.status === 429
        await save(member.id, {
          photo_url: await hostPhoto(supabase, file, photo),
          photo_source_key: `${COMMONS_KEY}${file.pageId}`,
          photo_credit: file.credit,
        })
      })
      summary.found += done
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, work))

  for (const member of clears)
    summary.cleared += await attempt(member, () =>
      save(member.id, { photo_url: null, photo_source_key: null, photo_credit: null }),
    )
  return summary
}

type Photo = Pick<
  import('@/types/database').Database['public']['Tables']['members']['Update'],
  'photo_url' | 'photo_source_key' | 'photo_credit'
>

/** Rangée sous le numéro du fichier d'origine : une image ne change jamais d'auteur. */
async function hostPhoto(
  supabase: ServiceClient,
  file: FreeFile,
  photo: Response,
): Promise<string> {
  const type = photo.headers.get('content-type') ?? ''
  if (!photo.ok || !type.startsWith('image/')) throw new Error(`HTTP ${photo.status} ${type}`)
  const path = `commons-${file.pageId}.webp`
  const image = await optimizeImageBuffer(await photo.arrayBuffer())
  const uploaded = await uploadVerified(supabase, BUCKET, path, image)
  if (!uploaded.ok) throw new Error(uploaded.error)
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}
