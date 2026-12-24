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
import { uploadWebpVerified } from '@/lib/images/upload'
import type { ServiceClient } from '@/lib/supabase/service'
import { USER_AGENT } from '@/lib/user-agent'

const BUCKET = 'member-photos'
/** Environ deux minutes de téléchargements ; le reste attend le lendemain. */
const PER_RUN = 80
const PAUSE_MS = 200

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
export async function fillPortraits(supabase: ServiceClient): Promise<PortraitsSummary> {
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

  for (const { member, file } of downloads.slice(0, PER_RUN)) {
    summary.found += await attempt(member, async () =>
      save(member.id, {
        photo_url: await hostPhoto(supabase, file),
        photo_source_key: `${COMMONS_KEY}${file.pageId}`,
        photo_credit: file.credit,
      }),
    )
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
  }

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
async function hostPhoto(supabase: ServiceClient, file: FreeFile): Promise<string> {
  const res = await fetch(file.url, {
    headers: { 'User-Agent': USER_AGENT },
  })
  const type = res.headers.get('content-type') ?? ''
  if (!res.ok || !type.startsWith('image/')) throw new Error(`HTTP ${res.status} ${type}`)
  const path = `commons-${file.pageId}.webp`
  const image = await optimizeImageBuffer(await res.arrayBuffer())
  const uploaded = await uploadWebpVerified(supabase, BUCKET, path, image)
  if (!uploaded.ok) throw new Error(uploaded.error)
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}
