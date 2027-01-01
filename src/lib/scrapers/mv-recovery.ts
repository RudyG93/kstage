import { PAGE_NOT_FOUND, scanFandomDiscography, type DiscographyScan } from './fandom-discography'
import { fetchInfobox, searchPageIds, searchTitles } from './debuts/fandom'
import { parseBirthdayFromWikitext } from './debuts/fandom-birthdays'
import { normalizeDebutName } from './debuts/wikipedia-debuts'
import { fetchLeads } from './kpop-wiki/client'
import { instagramOf } from './kpop-wiki/solo-career'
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
 * Complète `groups.name_aliases` avec les graphies officielles de l'infobox
 * (hangul, hanja, romanisation). SANS ça, un MV titré « 미완소년(未完少年)
 * 'PLUMA' MV » ne s'attribue jamais à MiiWAN : le gate `matchesGroup` ne
 * connaît que le nom latin. Fusion additive — les alias déjà saisis restent.
 */
// Un alias sert de PRÉDICAT (matching des stages, recherche) : trop court il
// matche tout, trop long ce n'est plus un nom, et les mots génériques d'une
// infobox fandom (« Korean », « stage name »…) ne désignent personne.
const ALIAS_STOPWORDS = new Set([
  'korean',
  'japanese',
  'chinese',
  'english',
  'stage name',
  'birth name',
  'real name',
  'former',
  'aka',
  'also known as',
  'n/a',
  'none',
  'tbа',
  'tba',
])

/**
 * Débris de syntaxe wikitext. La première version de ce garde ne testait que
 * « contient au moins une lettre » — deux fragments d'infobox sont donc passés
 * en base et y sont restés : `| katakana =` sur V8, et `에이엔 )}}` sur AEN,
 * où le NOM est bon mais traîne une fermeture de template. Ces alias servent de
 * PRÉDICAT au matching des MV et des stages : un `=` ou un `}}` n'y a rien à
 * faire, et un nom correct suivi de débris ne matchera jamais rien.
 */
const WIKITEXT_DEBRIS = /[|={}[\]<>]/

/**
 * Retire les débris en tête et en queue sans toucher au nom lui-même.
 *
 * Un brut qui contient `=` ou `|` est jeté SANS nettoyage : ces deux caractères
 * n'appartiennent jamais à un nom d'artiste, ils marquent une affectation de
 * champ d'infobox. Les nettoyer produirait un faux nom parfaitement plausible —
 * `| katakana =` devenait `katakana`, un alias que rien n'aurait ensuite
 * distingué d'un vrai.
 */
function cleanAlias(raw: string): string {
  if (/[=|]/.test(raw)) return ''
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^[\s{}[\]()<>,;:·—–-]+/, '')
    .replace(/[\s{}[\]()<>,;:·—–-]+$/, '')
    .trim()
}

function isUsableAlias(alias: string): boolean {
  if (alias.length < 2 || alias.length > 60) return false
  if (ALIAS_STOPWORDS.has(alias.toLowerCase())) return false
  // Un débris SUBSISTANT après nettoyage (au milieu du nom) le disqualifie.
  if (WIKITEXT_DEBRIS.test(alias)) return false
  // Au moins une lettre ou un chiffre : « — », « (?) » ne sont pas des noms.
  return /[\p{L}\p{N}]/u.test(alias)
}

/** Exposé pour les tests : ces deux gardes décident ce qui entre en base. */
export const __testables = { cleanAlias, isUsableAlias }

async function syncGroupAliases(
  supabase: ServiceClient,
  groupId: string,
  pageTitle: string,
  current: readonly string[],
): Promise<string[]> {
  for (const pageid of await searchPageIds(pageTitle, 3)) {
    const { infobox } = await fetchInfobox(pageid)
    if (!infobox?.name || normalizeDebutName(infobox.name) !== normalizeDebutName(pageTitle))
      continue
    // L'infobox fandom est une donnée EXTERNE, éditée par n'importe qui : ses
    // alias entraient bruts dans groups.name_aliases, qui sert ensuite de
    // PRÉDICAT au matching des stages et de la recherche. Un alias vide, long
    // ou générique y fait des dégâts silencieux — on le borne avant d'écrire.
    const merged = [...current]
    for (const raw of infobox.aliases) {
      const alias = cleanAlias(raw)
      if (!isUsableAlias(alias)) continue
      if (!merged.some((a) => a.toLowerCase() === alias.toLowerCase())) merged.push(alias)
    }
    if (merged.length > current.length) {
      await supabase.from('groups').update({ name_aliases: merged }).eq('id', groupId)
    }
    return merged
  }
  return [...current]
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
  if (error || others.length > 0) return
  await supabase
    .from('groups')
    .update({ name_aliases: [...aliases, korean] })
    .eq('id', groupId)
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
      reason: 'groupe introuvable',
    }

  const base = {
    groupSlug: group.slug,
    scanned: 0,
    inserted: 0,
    skipped: 0,
    units: 0,
    refused: [],
  }

  const who = group.is_solo ? await identityOf(supabase, groupId, group.links) : null
  const found = await findDiscography(group, who)
  if (!found) return { ...base, page: null, reason: PAGE_NOT_FOUND }
  const { page, scan } = found
  // Une fois trouvée, son adresse sert aussi aux robots des disques et des sorties.
  if (group.is_solo && !group.wiki_page)
    await supabase.from('groups').update({ wiki_page: page }).eq('id', groupId)

  // Alias AVANT le scrape : c'est le gate `matchesGroup` qui décide, et il lit
  // `name_aliases` fraîchement enrichis (hangul/hanja/roman). Pas pour un soliste
  // au nom partagé : « 지민 » désigne aussi bien Jimin d'AOA.
  if (group.is_solo) await completeSoloist(supabase, groupId, group.name_aliases ?? [], scan)
  else if (!group.name_aliases?.length) {
    await syncGroupAliases(supabase, groupId, group.name, [])
  }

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
    scanned: scan.videoIds.length,
    inserted: res.inserted,
    skipped: res.skipped,
    units: units + res.units,
    reason: res.inserted === 0 ? 'aucun MV nouveau retenu par les gates' : null,
  }
}
