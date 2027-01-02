import { releaseHour, republishedClips } from './clip-days'
import {
  mergeScans,
  PAGE_NOT_FOUND,
  scanFandomDiscography,
  type DiscographyScan,
} from './fandom-discography'
import { fetchInfobox, searchPageIds, searchTitles } from './debuts/fandom'
import { parseBirthdayFromWikitext } from './debuts/fandom-birthdays'
import { normalizeDebutName } from './debuts/wikipedia-debuts'
import { fetchLeads } from './kpop-wiki/client'
import { instagramOf } from './kpop-wiki/solo-career'
import { loadSubUnits } from './sub-units'
import { fetchVideosAsUploads, scrapeGroup } from './youtube'
import type { ServiceClient } from '@/lib/supabase/service'

/**
 * Récupération des MV manquants d'un groupe par sa DISCOGRAPHIE fandom
 * (nuit 2026-08-21) — le remède qui marche là où « relancer le scraper »
 * ne pouvait rien.
 *
 * Pourquoi : le scraper quotidien ne lit que les chaînes déclarées en
 * `sources`. Quand les MV d'un groupe vivent ailleurs (chaîne du label :
 * OURBIRTHDAY « SQUEEZY » sur JYP Entertainment), aucun nombre de relances ne
 * les fera apparaître. La discographie fandom, elle, cite les liens YouTube
 * quelle que soit la chaîne — et ne coûte rien.
 *
 * Coût par groupe : ~2-19 requêtes fandom (gratuites) + 1 unit YouTube par lot
 * de 50 vidéos. À comparer aux 200 units de la découverte par `search.list`,
 * dont le quota quotidien est étroit (429 constaté le 21/08).
 *
 * Les gates ne changent pas : `scrapeGroup` reçoit les vidéos en `uploads`
 * injectés et applique titre officiel, appartenance au groupe, durée ≥ 75 s,
 * dédup ±14 j, slug, mv_kind.
 */
export interface MvRecoveryResult {
  groupSlug: string
  /** Titre de page fandom résolu (null = groupe introuvable côté fandom). */
  page: string | null
  scanned: number
  inserted: number
  skipped: number
  units: number
  /** Titres des clips de ses propres disques, d'après le wiki, que nos règles ont écartés. */
  refused: string[]
  /** Clips rendus au jour de leur disque : « Amigo : 2011-06-02 → 2008-10-29 ». */
  redated: string[]
  reason: string | null
}

interface Artist {
  id: string
  name: string
  wiki_page: string | null
  is_solo: boolean
}

/** Ce qui distingue un soliste de ses homonymes. */
interface Identity {
  /** Ses groupes d'origine : leur fiche de membre mène à la sienne. */
  homes: string[]
  birthday: string | null
  instagram: string | null
}

async function identityOf(
  supabase: ServiceClient,
  soloistId: string,
  links: unknown,
): Promise<Identity> {
  const { data: own } = await supabase
    .from('members')
    .select('id, birthday')
    .eq('group_id', soloistId)
  const { data } = await supabase
    .from('members')
    .select('groups!inner(name)')
    .in(
      'canonical_id',
      (own ?? []).map(({ id }) => id),
    )
  return {
    homes: (data ?? []).map(({ groups }) => groups.name),
    birthday: own?.[0]?.birthday ?? null,
    instagram: handleOf((links as { instagram?: string } | null)?.instagram),
  }
}
const handleOf = (url: string | null | undefined) =>
  /instagram\.com\/([\w.]+)/i.exec(url ?? '')?.[1].toLowerCase() ?? null

/** « Taeyeon » mène à neuf personnes : la nôtre est née le même jour, ou a le même compte. */
async function findByIdentity(
  titles: readonly string[],
  { birthday, instagram }: Identity,
): Promise<string | undefined> {
  const leads = await fetchLeads(titles.filter((title) => !title.includes('/')).slice(0, 20))
  const pages = [...leads.values()]
  const his =
    pages.find(({ wikitext }) => instagram && handleOf(instagramOf(wikitext)) === instagram) ??
    pages.find(({ wikitext }) => birthday && parseBirthdayFromWikitext(wikitext) === birthday)
  return his?.title
}

/**
 * La page de l'artiste et les clips qu'elle cite. Un soliste a des homonymes : sa
 * page s'appelle « Jimin (BTS) », et « Jimin » ne mène à rien. Dix-neuf solistes
 * n'étaient jamais lus, Jimin et Jin compris.
 */
async function findDiscography(
  artist: Artist,
  who: Identity | null,
): Promise<{ page: string; scan: DiscographyScan } | null> {
  const titles = artist.wiki_page ? [artist.wiki_page] : []
  const found = who && !artist.wiki_page ? await searchTitles(`${artist.name} (`) : []
  if (who) {
    const homes = new Set(who.homes.map(normalizeDebutName))
    titles.push(
      ...found.filter((title) => {
        const [, name, group] = /^(.*) \(([^)]*)\)$/.exec(title) ?? []
        return (
          name !== undefined &&
          normalizeDebutName(name) === normalizeDebutName(artist.name) &&
          homes.has(normalizeDebutName(group))
        )
      }),
    )
  }
  for (const page of new Set([...titles, artist.name])) {
    const scan = await scanFandomDiscography(page)
    if (scan.reason !== PAGE_NOT_FOUND) return { page, scan }
  }
  const his = who && found.length > 0 ? await findByIdentity(found, who) : undefined
  if (his) return { page: his, scan: await scanFandomDiscography(his) }
  for (const pageid of await searchPageIds(artist.name, 5)) {
    const { infobox } = await fetchInfobox(pageid)
    if (!infobox?.name || normalizeDebutName(infobox.name) !== normalizeDebutName(artist.name))
      continue
    const scan = await scanFandomDiscography(infobox.name)
    if (scan.reason !== PAGE_NOT_FOUND) return { page: infobox.name, scan }
  }
  return null
}

/**
 * Le nom coréen et le nom de naissance d'un soliste, s'ils manquent. « 박재범, 기린 - 'CITY
 * BREEZE' » n'était à personne, et KOPIS n'annonce IU que sous le nom de 이지은 (2026-12-31).
 */
async function completeSoloist(
  supabase: ServiceClient,
  groupId: string,
  aliases: readonly string[],
  { names, birthName }: DiscographyScan,
): Promise<void> {
  if (birthName)
    await supabase
      .from('members')
      .update({ real_name: birthName })
      .eq('group_id', groupId)
      .is('real_name', null)

  const korean = names.find((name) => /^[가-힣]{2,}$/.test(name))
  if (!korean || aliases.some((alias) => /[가-힣]/.test(alias))) return
  // « 비비 » est BIBI et ViVi : un nom partagé ne désigne personne.
  const { data: others, error } = await supabase
    .from('groups')
    .select('id')
    .is('part_of', null)
    .contains('name_aliases', [korean])
    .limit(1)
  if (error || others.length > 0) return
  await supabase
    .from('groups')
    .update({ name_aliases: [...aliases, korean] })
    .eq('id', groupId)
}

/** Les clips datés du jour où leur vidéo a été remise en ligne. */
async function redate(
  supabase: ServiceClient,
  { id: groupId, name }: Artist,
  scan: DiscographyScan,
): Promise<string[]> {
  const { data: clips } = await supabase
    .from('events')
    .select('id, title, start_at, source_url')
    .eq('group_id', groupId)
    .eq('type', 'mv')
    .throwOnError()
  const republished = republishedClips(clips, scan, name)
  for (const { id, day } of republished)
    await supabase
      .from('events')
      .update({ start_at: releaseHour(day) })
      .eq('id', id)
      .throwOnError()
  return republished.map(
    ({ title, start_at, day }) => `${title} : ${start_at.slice(0, 10)} → ${day}`,
  )
}

export async function recoverMvsFromFandom(
  supabase: ServiceClient,
  groupId: string,
  apiKey: string,
): Promise<MvRecoveryResult> {
  const { data: group } = await supabase
    .from('groups')
    .select('id, slug, name, name_aliases, wiki_page, is_solo, links')
    .eq('id', groupId)
    .single()
  if (!group)
    return {
      groupSlug: '?',
      page: null,
      scanned: 0,
      inserted: 0,
      skipped: 0,
      units: 0,
      refused: [],
      redated: [],
      reason: 'groupe introuvable',
    }

  const base = {
    groupSlug: group.slug,
    scanned: 0,
    inserted: 0,
    skipped: 0,
    units: 0,
    refused: [],
    redated: [],
  }

  const who = group.is_solo ? await identityOf(supabase, groupId, group.links) : null
  const found = await findDiscography(group, who)
  if (!found) return { ...base, page: null, reason: PAGE_NOT_FOUND }
  const { page } = found
  const ofUnits: DiscographyScan[] = []
  for (const { main, wiki_page } of group.is_solo ? [] : await loadSubUnits(supabase))
    if (main === groupId && wiki_page) ofUnits.push(await scanFandomDiscography(wiki_page))
  const scan = mergeScans(found.scan, ofUnits)
  // Une fois trouvée, son adresse sert aussi aux robots des disques et des sorties.
  if (group.is_solo && !group.wiki_page)
    await supabase.from('groups').update({ wiki_page: page }).eq('id', groupId)

  // Avant le relevé : c'est `matchesGroup` qui décide, et il lit `name_aliases`. Ceux d'un
  // groupe viennent de `group-status`, chaque jour.
  if (group.is_solo) await completeSoloist(supabase, groupId, group.name_aliases ?? [], scan)

  if (scan.videoIds.length === 0)
    return { ...base, page, reason: scan.reason ?? 'aucun lien MV dans la discographie' }

  const { items, units } = await fetchVideosAsUploads(scan.videoIds, apiKey)
  if (items.length === 0)
    return { ...base, page, units, scanned: scan.videoIds.length, reason: 'vidéos indisponibles' }

  // Source EXISTANTE si le groupe en a une (l'event garde alors son source_id),
  // sinon source synthétique : id vide = pas de row `sources` à stamper.
  const { data: src } = await supabase
    .from('sources')
    .select('id, url')
    .eq('group_id', groupId)
    .eq('type', 'youtube_api')
    .limit(1)
    .maybeSingle()

  const res = await scrapeGroup(
    { id: src?.id ?? '', url: src?.url ?? '', group_id: groupId },
    apiKey,
    supabase,
    { uploads: items.map((item) => ({ ...item, credit: scan.clips.get(item.videoId) })) },
  )

  return {
    groupSlug: group.slug,
    page,
    refused: res.refused,
    redated: await redate(supabase, group, scan),
    scanned: scan.videoIds.length,
    inserted: res.inserted,
    skipped: res.skipped,
    units: units + res.units,
    reason: res.inserted === 0 ? 'aucun MV nouveau retenu par les gates' : null,
  }
}
