/**
 * Auto-découverte des debuts (R4-I) — orchestration :
 *   1. DÉTECTION  : Category:{YYYY}_debuts sur kpop.fandom (diff contre
 *      debut_candidates, idempotence par fandom_pageid).
 *   2. GATE       : auto-création SEULEMENT si date de debut concrète ET un
 *      signal d'AUDIENCE réel — chaîne YouTube vérifiée (forHandle, ≥ 10k subs)
 *      OU fans Deezer ≥ 5k (R10 : plus de « label déjà en base » seul, qui
 *      laissait passer tout nugu d'une major). Le reste part en revue admin
 *      (/admin). Scan BACKFILLÉ sur les 3 années passées + année courante.
 *   3. CRÉATION   : groups + members (lineup annoncé, actifs) + source
 *      youtube_api vérifiée (le cron scrape-youtube prend le relais) + event
 *      release « {name} debut » — les crons existants (kpopofficial,
 *      wikipedia, refresh-images) enrichissent ensuite tout seuls.
 */
import type { Json } from '@/types/database'
import { kstToUtcISO } from '@/lib/events/date'
import { optimizeImageBuffer } from '@/lib/images/optimize'
import { uploadWebpVerified } from '@/lib/images/upload'
import { findFirstImage } from '@/lib/images/first-image'
import { refreshMemberPhotos } from '@/lib/images/refresh'
import { findCanonicalMatch, type PersonEvidence } from '@/lib/members/matching'
import { samePersonInGroup } from '@/lib/members/names'
import { samePersonName, unsortPersonName } from '@/lib/scrapers/person-name'
import { fetchMbEnrichment } from '@/lib/scrapers/musicbrainz'
import {
  fetchDebutCategory,
  fetchInfobox,
  findOnFandom,
  resolveImageUrl,
  searchPageIds,
  type FandomInfobox,
} from './fandom'
import { fetchMemberBirthday } from './fandom-birthdays'
import { fetchWikipediaDebutNames, normalizeDebutName } from './wikipedia-debuts'
import { discoverChannelsForGroup, seedAndBackfillChannel } from '@/lib/scrapers/channel-discovery'
import { scrapeGroup } from '@/lib/scrapers/youtube'
import type { ServiceClient } from '@/lib/supabase/service'
import { USER_AGENT } from '@/lib/user-agent'
import { MIN_DEEZER_FANS, MIN_YT_SUBS } from '@/lib/debuts/standing'

// Bornes de run : la catégorie fandom contient ~100+ pages au premier scan —
// on avale le stock en quelques jours sans faire déborder le cron (parse =
// 1 requête/page). En régime établi : 0-2 nouvelles pages/jour.
const MAX_PARSES_PER_RUN = 12
// Le gate exige un signal d'AUDIENCE réel (YT subs OU fans Deezer) — l'ancien
// « label déjà en base » laissait passer tout nugu d'une major (biais 2026).
// Sans date de début, l'audience doit porter la décision seule : on double la
// barre. 10 000 fans Deezer ou 20 000 abonnés, ce n'est plus un nugu.
const STRONG_AUDIENCE_FACTOR = 2
const GROUP_PHOTO_BUCKET = 'group-photos'

/** Fans Deezer d'un artiste (match exact du nom, meilleur nb_fan) — signal de popularité du gate. */
export async function deezerFans(name: string): Promise<number> {
  try {
    const res = await fetch(
      `https://api.deezer.com/search/artist?limit=5&q=${encodeURIComponent(name)}`,
    )
    if (!res.ok) return 0
    const items = ((await res.json()) as { data?: { name: string; nb_fan: number }[] }).data ?? []
    const n = (s: string) =>
      s
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^a-z0-9]/g, '')
    // Un nom tout en coréen se réduit à rien, et « rien » les égale tous.
    if (!n(name)) return 0
    return (
      items.filter((a) => a?.name && n(a.name) === n(name)).sort((a, b) => b.nb_fan - a.nb_fan)[0]
        ?.nb_fan ?? 0
    )
  } catch {
    return 0
  }
}

export interface DebutCandidatePayload {
  name: string
  debutDate: string | null
  label: string | null
  members: string[]
  youtubeHandle: string | null
  instagram: string | null
  imageUrl: string | null
  wikipediaListed: boolean
  ytVerified: { channelId: string; subs: number } | null
  fandomUrl: string
  reason?: string
  /** Fans Deezer au moment du scan (Phase 3 Lot 3) — persisté pour que la
   * revue admin voie le signal d'audience qui a décidé du gate. */
  deezerFans?: number
  /** Nature de la page fandom (2026-08-20) : « members vide » ≠ soliste —
   * absent sur les payloads legacy (re-résolu best-effort à la création). */
  kind?: 'group' | 'artist' | 'unknown'
  /** Dernière lecture de sa chaîne. `ytVerified` garde le chiffre du premier jour. */
  audience?: { subs: number; readAt: string }
}

/**
 * Décision du gate d'auto-création (Phase 3 Lot 3 — pur, testable) :
 * confidence = `monitored` si chaîne vérifiée (canal MV sûr), sinon
 * `candidate` (quarantaine : noindex, hors sitemap, jamais notifié). C'est LE
 * point unique qui incarne le garde-fou de l'audit : « ne jamais publier une
 * identité ambiguë pour augmenter le compteur ».
 *
 * **La date de début n'est plus exigée quand l'audience est FORTE** (décision
 * Rudy 2026-08-24). L'exiger dans tous les cas biaisait la porte contre les
 * SOLISTES : la fiche fandom d'un membre parti en solo n'a pas de champ
 * « debut », alors que celle d'un groupe en a un. Résultat mesuré au moment de
 * la décision : 13 candidats à 5 000-85 000 fans Deezer dormaient en `pending`
 * — Chanyeol (84 621), Suga (78 284), Cha Eun Woo (32 384), Taeyong (30 960),
 * Ten, Jaehyun, Irene — pendant qu'un groupe inconnu avec une date propre et
 * 5 001 fans passait. Le filtre n'écartait pas l'obscurité, il écartait une
 * FORME de fiche.
 *
 * Deux barres, donc :
 *   - audience normale + date concrète → on crée (règle d'origine) ;
 *   - audience FORTE (2× la barre) → on crée même sans date.
 * Le second seuil est délibérément haut : sans date, on perd un signal de
 * vérification, l'audience doit le compenser.
 */
export function debutGateDecision(
  payload: Pick<DebutCandidatePayload, 'debutDate' | 'ytVerified'>,
  deezerFanCount: number,
): { autoCreate: boolean; confidence: 'monitored' | 'candidate' } {
  const subs = payload.ytVerified?.subs ?? 0
  const audience = subs >= MIN_YT_SUBS || deezerFanCount >= MIN_DEEZER_FANS
  const audienceForte =
    subs >= MIN_YT_SUBS * STRONG_AUDIENCE_FACTOR ||
    deezerFanCount >= MIN_DEEZER_FANS * STRONG_AUDIENCE_FACTOR
  return {
    autoCreate: (payload.debutDate !== null && audience) || audienceForte,
    confidence: payload.ytVerified ? 'monitored' : 'candidate',
  }
}

export interface DebutIngestResult {
  scanned: number
  newPages: number
  created: string[]
  pending: string[]
  dismissed: number
  blocked: boolean
  errors: string[]
}

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

export async function verifyYouTubeHandle(
  handle: string,
  apiKey: string,
): Promise<{ channelId: string; subs: number } | null> {
  const res = await fetch(
    `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&forHandle=${encodeURIComponent(handle)}&key=${apiKey}`,
  )
  if (!res.ok) return null
  const data = (await res.json()) as {
    items?: { id: string; statistics?: { subscriberCount?: string } }[]
  }
  const item = data.items?.[0]
  if (!item) return null
  return { channelId: item.id, subs: Number(item.statistics?.subscriberCount ?? 0) }
}

/** Self-host de l'image fandom (hotlink static.wikia interdit de fait). */
async function selfHostGroupImage(
  supabase: ServiceClient,
  slug: string,
  imageUrl: string,
): Promise<string | null> {
  try {
    const { data: buckets } = await supabase.storage.listBuckets()
    if (!buckets?.some((b) => b.name === GROUP_PHOTO_BUCKET)) {
      await supabase.storage.createBucket(GROUP_PHOTO_BUCKET, { public: true })
    }
    const res = await fetch(imageUrl, {
      headers: { 'User-Agent': USER_AGENT },
    })
    const type = res.headers.get('content-type')?.split(';')[0].trim() ?? ''
    if (!res.ok || !type.startsWith('image/')) {
      console.error(`debuts image ${slug}: HTTP ${res.status} ${type}`)
      return null
    }
    const bytes = await res.arrayBuffer()
    if (bytes.byteLength < 1024) return null
    // Normalisation systématique (≤800 px, webp) : les originaux fandom
    // dépassaient parfois 10 Mo → Cloudinary fetch cassé à l'affichage.
    const optimized = await optimizeImageBuffer(bytes)
    const path = `${slug}.webp`
    const up = await uploadWebpVerified(supabase, GROUP_PHOTO_BUCKET, path, optimized)
    if (!up.ok) return null
    return supabase.storage.from(GROUP_PHOTO_BUCKET).getPublicUrl(path).data.publicUrl
  } catch {
    return null
  }
}

/**
 * Un même artiste attend souvent dans les DEUX files : repéré sur Fandom, et vu
 * dans une émission. L'ajouter depuis l'une ne fermait qu'elle : N.TOP, déjà sur
 * le site, restait à trier dans l'autre et aurait été « ajouté » le lendemain.
 */
export async function closeQueues(
  supabase: ServiceClient,
  name: string,
  groupId: string,
): Promise<void> {
  const wanted = normalizeDebutName(name)
  const [{ data: debuts }, { data: lineup }] = await Promise.all([
    supabase.from('debut_candidates').select('id, page_title, payload').eq('status', 'pending'),
    supabase.from('lineup_unmatched').select('name_norm, display_name').eq('status', 'pending'),
  ])
  const sameName = (other: string) => normalizeDebutName(other) === wanted

  for (const row of debuts ?? []) {
    const listed = (row.payload as { name?: string } | null)?.name ?? row.page_title
    if (!sameName(listed)) continue
    await supabase
      .from('debut_candidates')
      .update({ status: 'created', group_id: groupId, decided_at: new Date().toISOString() })
      .eq('id', row.id)
  }
  for (const row of lineup ?? []) {
    if (!sameName(row.display_name)) continue
    await supabase
      .from('lineup_unmatched')
      .update({ status: 'created' })
      .eq('name_norm', row.name_norm)
  }
}

/**
 * Crée groupe + membres + source + event debut depuis un payload candidat.
 * Utilisé par le gate automatique ET par le bouton Ajouter de /admin.
 *
 * RÉCUPÉRABLE (Phase 3 Lot 3, action « création transactionnelle ou
 * récupérable ») : chaque étape est idempotente et un rappel REPREND une
 * création interrompue (groupe déjà là → resume, membres insérés par
 * différence, source tolérante au duplicate, event déjà idempotent). Pas de
 * RPC transactionnelle : l'upload Storage n'est pas transactionnable et le
 * bouton Ajouter de /admin devient « retry = resume » gratuitement.
 * Les échecs d'étapes remontent dans `stepErrors` (visibles en scrape_log).
 */
export async function createFromPayload(
  supabase: ServiceClient,
  payload: DebutCandidatePayload,
): Promise<
  { groupId: string; resumed: boolean; visible: boolean; stepErrors: string[] } | { error: string }
> {
  if (!payload.name) return { error: 'payload sans nom' }
  const stepErrors: string[] = []

  // Nature de la page (incident Yuqi/TOZ 2026-08-20) : « members vide » ne
  // veut pas dire soliste — un groupe pré-debut sans lineup parsé était créé
  // is_solo à tort, et un vrai soliste sans le patron membre Soloist. Les
  // payloads legacy (avant `kind`) sont re-résolus best-effort via fandom.
  let kind = payload.kind ?? null
  if (kind == null && payload.members.length === 0) {
    try {
      for (const pageid of await searchPageIds(payload.name, 5)) {
        const { infobox } = await fetchInfobox(pageid)
        if (
          infobox?.name &&
          normalizeDebutName(infobox.name) === normalizeDebutName(payload.name)
        ) {
          kind = infobox.kind
          break
        }
      }
    } catch (e) {
      stepErrors.push(`kind resolve: ${String(e)}`)
    }
    // Trace VISIBLE (review 2026-08-20) : searchPageIds/fetchInfobox avalent
    // les 403/miss sans throw — sans ce marqueur, un vrai soliste au kind
    // irrésolu devient silencieusement un groupe à 0 membre.
    if (kind == null || kind === 'unknown')
      stepErrors.push(`kind non résolu pour « ${payload.name} » (members vide) → créé en groupe`)
  }
  const isSolo = kind === 'artist'

  // Slug unique (collision → suffixe année).
  const base = slugify(payload.name)
  if (!base) return { error: `slug vide pour « ${payload.name} »` }
  const { data: taken } = await supabase
    .from('groups')
    .select('id, slug, name')
    .ilike('slug', `${base}%`)
  const takenSet = new Set((taken ?? []).map((g) => g.slug))

  // RESUME : si un groupe du MÊME NOM existe déjà (création interrompue après
  // l'insert groups, ou re-clic admin), on reprend son id et on complète les
  // étapes manquantes au lieu d'échouer sur « slug déjà pris ».
  const sameName = (taken ?? []).find(
    (g) => normalizeDebutName(g.name) === normalizeDebutName(payload.name),
  )
  let groupId: string
  let slug: string
  let resumed = false
  if (sameName) {
    groupId = sameName.id
    slug = sameName.slug
    resumed = true
  } else {
    slug = !takenSet.has(base) ? base : `${base}-${payload.debutDate?.slice(0, 4) ?? 'new'}`
    if (takenSet.has(slug)) return { error: `slug déjà pris: ${slug}` }

    const links: Record<string, string> = {}
    if (payload.ytVerified)
      links.youtube = `https://www.youtube.com/channel/${payload.ytVerified.channelId}`
    if (payload.instagram) links.instagram = `https://www.instagram.com/${payload.instagram}`

    const image = payload.imageUrl
      ? await selfHostGroupImage(supabase, slug, payload.imageUrl)
      : null

    const { data: group, error: groupErr } = await supabase
      .from('groups')
      .insert({
        slug,
        name: payload.name,
        agency: payload.label,
        debut_date: payload.debutDate,
        image_url: image,
        links: links as Json,
        is_solo: isSolo,
        // Tier de confiance (Phase 3 Lot 2, audit §4.1) : un groupe auto-créé
        // n'est JAMAIS `verified` d'emblée — cf. debutGateDecision.
        confidence: payload.ytVerified ? 'monitored' : 'candidate',
      })
      .select('id')
      .single()
    if (groupErr || !group) return { error: `insert group: ${groupErr?.message}` }
    groupId = group.id
  }

  // Soliste → membre Soloist canonique (patron Lisa : groupe is_solo + membre
  // position='Soloist', slug = slug du solo). Sans lui : pas de redirect
  // /artists, absent de l'onglet Solo, aucune career (incident Yuqi/Yves).
  if (isSolo) {
    const { data: existingSoloist } = await supabase
      .from('members')
      .select('id')
      .eq('group_id', groupId)
      .eq('position', 'Soloist')
      .maybeSingle()
    if (!existingSoloist) {
      const { error: soErr } = await supabase.from('members').insert({
        group_id: groupId,
        stage_name: payload.name,
        position: 'Soloist',
        status: 'active',
        slug,
      })
      if (soErr && soErr.code !== '23505') stepErrors.push(`soloist member: ${soErr.message}`)
    }
  }

  // Lineup annoncé → membres ACTIFS, insérés PAR DIFFÉRENCE (resume-safe : les
  // slugs membres sont déterministes `${slug}-${stage}`).
  if (payload.members.length > 0) {
    const { data: existingMembers } = await supabase
      .from('members')
      .select('slug')
      .eq('group_id', groupId)
    const existingSlugs = new Set((existingMembers ?? []).map((m) => m.slug))
    const rows = payload.members
      .map((stage) => ({
        group_id: groupId,
        stage_name: stage.replace(/\s*\([^)]*\)\s*$/, ''),
        status: 'active' as const,
        slug: `${slug}-${slugify(stage.replace(/\s*\([^)]*\)\s*$/, ''))}`,
      }))
      .filter((r) => !existingSlugs.has(r.slug))
    if (rows.length > 0) {
      const { error: mErr } = await supabase.from('members').insert(rows)
      if (mErr) stepErrors.push(`members: ${mErr.message}`)
    }
  }

  // Source YouTube vérifiée → le cron quotidien scrape-youtube ingérera les MVs.
  // Idempotent via unique(url, group_id) — le duplicate est un resume normal.
  if (payload.ytVerified) {
    const { error: sErr } = await supabase.from('sources').insert({
      type: 'youtube_api',
      name: `${payload.name} — YouTube`,
      url: `https://www.youtube.com/channel/${payload.ytVerified.channelId}`,
      channel_id: payload.ytVerified.channelId,
      subscriber_count: payload.ytVerified.subs,
      group_id: groupId,
    })
    if (sErr && sErr.code !== '23505') stepErrors.push(`source: ${sErr.message}`)
  }

  // Enrichissement MusicBrainz BEST-EFFORT (Lot L 2026-07-17, décision Rudy :
  // « faire ça propre ») : réseaux/streaming officiels + birthdays des membres.
  // Un échec MB n'échoue jamais la création — journalisé en stepErrors.
  try {
    const mb = await fetchMbEnrichment(payload.name)
    if (mb) {
      // Liens : merge SANS écraser l'existant (fandom / chaîne YT vérifiée priment).
      const { data: g } = await supabase.from('groups').select('links').eq('id', groupId).single()
      const currentLinks = (g?.links ?? {}) as Record<string, string>
      const mergedLinks = { ...mb.links, ...currentLinks }
      if (Object.keys(mergedLinks).length > Object.keys(currentLinks).length) {
        const { error: lErr } = await supabase
          .from('groups')
          .update({ links: mergedLinks as Json })
          .eq('id', groupId)
        if (lErr) stepErrors.push(`mb links: ${lErr.message}`)
      }
      // Membres : birthday par match normalisé (nom MB souvent hangul, le
      // romanisé vit dans sort-name) ; membre MB absent du roster → inséré
      // seulement si le sort-name est un romanisé propre (jamais de stage_name
      // hangul deviné).
      // Un SOLISTE n'a qu'un membre : lui-même. Même avec le filtre de
      // direction MusicBrainz, ne jamais peupler le roster d'un solo depuis
      // les relations d'artiste (garde de ceinture et bretelles — cas Dayoung
      // qui héritait de « WJSN CHOCOME » comme membre).
      if (mb.members.length > 0 && !isSolo) {
        const { data: memberRows } = await supabase
          .from('members')
          .select('id, stage_name, birthday')
          .eq('group_id', groupId)
        for (const person of mb.members) {
          // Match élargi aux FORMES du nom (nuit 2026-08-21) : le sort-name MB
          // « Park, Han-bin » désigne le membre déjà en base sous son stage
          // name « Hanbin ». Sans ça, MB créait un second membre — EVNNE avait
          // 9 rows pour 5 personnes, virgule affichée à l'écran comprise.
          const match = (memberRows ?? []).find(
            (m) =>
              samePersonName(m.stage_name, person.sortName ?? '') ||
              samePersonName(m.stage_name, person.name ?? '') ||
              samePersonInGroup(m, {
                stage_name: unsortPersonName(person.sortName ?? ''),
                birthday: person.birthday,
              }),
          )
          if (match) {
            if (!match.birthday && person.birthday) {
              const { error: bErr } = await supabase
                .from('members')
                .update({ birthday: person.birthday })
                .eq('id', match.id)
              if (bErr) stepErrors.push(`mb birthday ${person.sortName}: ${bErr.message}`)
            }
          } else if (person.sortName && /^[\x20-\x7e]+$/.test(person.sortName)) {
            // Nom AFFICHABLE : jamais la forme inversée « Park, Han-bin » —
            // elle finissait telle quelle sur les pages membres.
            const display = unsortPersonName(person.sortName)
            const { error: iErr } = await supabase.from('members').insert({
              group_id: groupId,
              stage_name: display,
              status: 'active',
              slug: `${slug}-${slugify(display)}`,
              birthday: person.birthday,
            })
            if (iErr && iErr.code !== '23505')
              stepErrors.push(`mb member ${display}: ${iErr.message}`)
          }
        }
      }
    }
  } catch (e) {
    stepErrors.push(`musicbrainz: ${String(e)}`)
  }

  // Repli fandom sur les dates que MusicBrainz n'a pas. MB référence mal les
  // groupes récents : TUIDE, créé le jour de son début, est reparti avec 7
  // membres et zéro date. Or sans date de naissance un membre n'existe pas
  // dans le calendrier — c'est elle qui produit l'event anniversaire.
  // Mesuré sur 20 membres tirés des 623 sans date : 19 récupérés sur fandom.
  try {
    const { data: sansDate } = await supabase
      .from('members')
      .select('id, stage_name')
      .eq('group_id', groupId)
      .is('canonical_id', null)
      .is('birthday', null)
    for (const m of sansDate ?? []) {
      const b = await fetchMemberBirthday(m.stage_name, payload.name)
      if (!b) continue
      const { error: bErr } = await supabase.from('members').update({ birthday: b }).eq('id', m.id)
      if (bErr) stepErrors.push(`fandom birthday ${m.stage_name}: ${bErr.message}`)
    }
  } catch (e) {
    stepErrors.push(`fandom birthdays: ${String(e)}`)
  }

  // Dédup de personnes cross-groupe (round 2026-07-18, cas SuA/JiU/Yoohyeon
  // recréées par la création du sub-unit UAU) : chaque nouveau membre est
  // canonical-lié à sa row d'origine si la preuve est FORTE (real_name, ou
  // birthday posé par MusicBrainz + stage name) et UNIQUE — l'ambigu reste
  // NULL et remonte dans /admin/robots. Placé APRÈS l'enrichissement MB (qui
  // fournit les birthdays). Best-effort.
  try {
    const { data: groupMembers } = await supabase
      .from('members')
      .select('id, stage_name, real_name, birthday, canonical_id, group_id')
      .eq('group_id', groupId)
      .is('canonical_id', null)
    if (groupMembers && groupMembers.length > 0) {
      // Tout le reste du roster, paginé (cap PostgREST 1000 rows).
      const others: PersonEvidence[] = []
      for (let from = 0; ; from += 1000) {
        const { data: page } = await supabase
          .from('members')
          .select('id, stage_name, real_name, birthday, canonical_id, group_id')
          .neq('group_id', groupId)
          .range(from, from + 999)
        others.push(...(page ?? []))
        if (!page || page.length < 1000) break
      }
      for (const m of groupMembers) {
        const target = findCanonicalMatch(m, others)
        if (!target) continue
        if (isSolo) {
          // Direction INVERSÉE pour un soliste (patron Lisa : blackpink-lisa
          // pointe canonical → membre Soloist, jamais l'inverse — un Soloist
          // avec canonical_id disparaîtrait de l'onglet Solo/getSoloArtists).
          const other = others.find((o) => o.id === target)
          if (other && other.canonical_id == null) {
            // Anti-chaîne (invariant 0012, review 2026-08-20) : si target était
            // déjà TÊTE canonique d'autres rows, les re-pointer sur le Soloist
            // AVANT de lier target — sinon B → target → Soloist (chaîne que
            // les consommateurs canonical_id.eq ne suivent pas).
            const { error: rErr } = await supabase
              .from('members')
              .update({ canonical_id: m.id })
              .eq('canonical_id', target)
            if (rErr) stepErrors.push(`canonical (solo re-point) ${m.stage_name}: ${rErr.message}`)
            const { error: cErr } = await supabase
              .from('members')
              .update({ canonical_id: m.id })
              .eq('id', target)
              .is('canonical_id', null)
            if (cErr) stepErrors.push(`canonical (solo) ${m.stage_name}: ${cErr.message}`)
          }
          continue
        }
        const { error: cErr } = await supabase
          .from('members')
          .update({ canonical_id: target })
          .eq('id', m.id)
        if (cErr) stepErrors.push(`canonical ${m.stage_name}: ${cErr.message}`)
      }
    }
  } catch (e) {
    stepErrors.push(`canonical: ${String(e)}`)
  }

  // Event debut (release) — idempotent par (source_url, group_id), comme
  // comeback-ingest. Titre sans tiret : displayEventTitle le rend tel quel.
  if (payload.debutDate) {
    const [y, m, d] = payload.debutDate.split('-').map(Number)
    const { data: existing } = await supabase
      .from('events')
      .select('id')
      .eq('group_id', groupId)
      .eq('source_url', payload.fandomUrl)
      .maybeSingle()
    if (!existing) {
      const { error: eErr } = await supabase.from('events').insert({
        group_id: groupId,
        type: 'release',
        title: `${payload.name} debut`,
        // 18:00 KST = heure standard des sorties digitales coréennes (réforme
        // Gaon 2017) — mais elle est SYNTHÉTIQUE ici (l'infobox n'a que la
        // date) → `tentative` : quand kpopofficial annonce l'heure réelle, la
        // fusion near-dup peut promouvoir start_at/status/titre (round
        // 2026-07-18 — en confirmed, l'upgrade ne se déclenchait jamais).
        start_at: kstToUtcISO(y, m - 1, d, 18, 0),
        status: 'tentative',
        source_url: payload.fandomUrl,
      })
      if (eErr) stepErrors.push(`event: ${eErr.message}`)
    }
  }

  // Photos membres IMMÉDIATES (best-effort, round 2026-07-18) : sans ça, un
  // nouveau groupe attend la rotation quotidienne (~100/j) et s'affiche avec
  // des avatars vides pendant des jours (cas idntt). Échec ≠ échec création —
  // la rotation refresh-images reste le filet de sécurité.
  try {
    await refreshMemberPhotos(supabase, { groupId, batch: 30 })
  } catch (e) {
    stepErrors.push(`photos: ${String(e)}`)
  }

  await closeQueues(supabase, payload.name, groupId)

  // Sans image, pas de publication : la chercher maintenant, pas demain.
  let visible = false
  try {
    visible = await findFirstImage(supabase, groupId, process.env.YOUTUBE_API_KEY)
  } catch (e) {
    stepErrors.push(String(e))
  }

  return { groupId, resumed, visible, stepErrors }
}

export interface NamedIngestResult {
  /** `visible` : il a une image, donc il est déjà sur le site. */
  created: { name: string; groupId: string; visible: boolean }[]
  skipped: { name: string; reason: string }[]
}

/**
 * Ajout CIBLÉ de groupes par NOM (hors scan de catégorie) — pour rattraper
 * immédiatement des groupes populaires précis (RESCENE, PLAVE…) sans attendre
 * que le backfill alphabétique du cron y arrive. Résout la page fandom par
 * recherche, réutilise le MÊME dossier complet (createFromPayload : group +
 * members + source YT + event debut). Non-destructif (skip si déjà en base).
 */
export async function ingestNamedGroups(
  supabase: ServiceClient,
  names: string[],
  opts: { youtubeKey?: string } = {},
): Promise<NamedIngestResult> {
  const created: NamedIngestResult['created'] = []
  const skipped: NamedIngestResult['skipped'] = []
  const { data: existingGroups } = await supabase.from('groups').select('name')
  const knownNames = new Set((existingGroups ?? []).map((g) => normalizeDebutName(g.name)))
  const wikipediaNames = await fetchWikipediaDebutNames(new Date().getUTCFullYear())

  for (const name of names) {
    if (knownNames.has(normalizeDebutName(name))) {
      skipped.push({ name, reason: 'already-in-db' })
      continue
    }
    let infobox: FandomInfobox | null
    try {
      infobox = await findOnFandom(name)
    } catch {
      skipped.push({ name, reason: 'search-failed' })
      continue
    }
    if (!infobox) {
      skipped.push({ name, reason: 'no-infobox-match' })
      continue
    }
    // « 베이비돈크라이 » : c'est Baby DONT Cry, déjà là sous son nom latin.
    if (knownNames.has(normalizeDebutName(infobox.name))) {
      skipped.push({ name, reason: 'already-in-db' })
      continue
    }
    const ytVerified =
      infobox.youtubeHandle && opts.youtubeKey
        ? await verifyYouTubeHandle(infobox.youtubeHandle, opts.youtubeKey)
        : null
    const imageUrl = infobox.imageFile ? await resolveImageUrl(infobox.imageFile) : null
    const out = await createFromPayload(supabase, {
      name: infobox.name,
      debutDate: infobox.debutDate,
      label: infobox.label,
      members: infobox.members,
      youtubeHandle: infobox.youtubeHandle,
      instagram: infobox.instagram,
      imageUrl,
      wikipediaListed: wikipediaNames.has(normalizeDebutName(infobox.name)),
      ytVerified,
      fandomUrl: `https://kpop.fandom.com/wiki/${encodeURIComponent(infobox.name.replace(/ /g, '_'))}`,
      kind: infobox.kind,
    })
    if ('groupId' in out)
      created.push({ name: infobox.name, groupId: out.groupId, visible: out.visible })
    else skipped.push({ name, reason: out.error })
  }
  return { created, skipped }
}

/** Ajouts d'office par passage : chacun prend 10 à 25 secondes. */
const MAX_LATE_ADDS = 3

interface Waiting {
  id: string
  payload: DebutCandidatePayload
}

/** Parmi ceux qui attendent, ceux qui passent la barre aujourd'hui, les plus suivis d'abord. */
export function whoGrew(
  waiting: readonly Waiting[],
  subscribers: ReadonlyMap<string, number>,
): Waiting[] {
  return waiting
    .flatMap(({ id, payload }) => {
      const channelId = payload.ytVerified?.channelId
      const subs = channelId && subscribers.get(channelId)
      return subs ? [{ id, subs, payload: { ...payload, ytVerified: { channelId, subs } } }] : []
    })
    .filter(({ payload }) => debutGateDecision(payload, payload.deezerFans ?? 0).autoCreate)
    .sort((a, b) => b.subs - a.subs)
    .slice(0, MAX_LATE_ADDS)
}

/**
 * Relit l'audience de ceux qui attendent. Un groupe se juge le jour où Fandom le
 * liste, souvent la veille de ses débuts : A2O LITE avait 1 340 abonnés, et la
 * première place de Melon deux jours plus tard. Personne ne l'a jamais relu.
 * Une requête YouTube (1 unité) pour 50 candidats.
 */
async function addThoseWhoGrew(
  supabase: ServiceClient,
  apiKey: string,
  result: DebutIngestResult,
): Promise<void> {
  const { data } = await supabase
    .from('debut_candidates')
    .select('id, payload')
    .eq('status', 'pending')
    .not('payload->ytVerified->>channelId', 'is', null)
    .order('detected_at', { ascending: false })
    .limit(500)
  const waiting = (data ?? []).map((row) => ({
    id: row.id,
    payload: row.payload as unknown as DebutCandidatePayload,
  }))

  const subscribers = new Map<string, number>()
  for (let i = 0; i < waiting.length; i += 50) {
    const ids = waiting.slice(i, i + 50).map(({ payload }) => payload.ytVerified!.channelId)
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=statistics&maxResults=50&id=${ids.join(',')}&key=${apiKey}`,
    )
    if (!res.ok) throw new Error(`channels.list HTTP ${res.status}`)
    const { items = [] } = (await res.json()) as {
      items?: { id: string; statistics?: { subscriberCount?: string } }[]
    }
    for (const item of items)
      subscribers.set(item.id, Number(item.statistics?.subscriberCount ?? 0))
  }

  const added = whoGrew(waiting, subscribers)
  const readAt = new Date().toISOString()
  for (const { id, payload } of waiting) {
    const subs = subscribers.get(payload.ytVerified!.channelId)
    const last = payload.audience?.subs ?? payload.ytVerified!.subs
    // En dessous de 5 % d'écart, l'écrire n'apprend rien.
    if (subs === undefined || Math.abs(subs - last) < last * 0.05) continue
    await supabase
      .from('debut_candidates')
      .update({ payload: { ...payload, audience: { subs, readAt } } as unknown as Json })
      .eq('id', id)
  }

  for (const { id, payload } of added) {
    const made = await createFromPayload(supabase, payload)
    if ('error' in made) {
      result.errors.push(`${payload.name}: ${made.error}`)
      continue
    }
    result.created.push(payload.name)
    await supabase
      .from('debut_candidates')
      .update({ status: 'created', group_id: made.groupId, decided_at: new Date().toISOString() })
      .eq('id', id)
  }
}

const SILENT_PER_RUN = 10

/**
 * Ceux qui n'avaient pas de chaîne le jour où Fandom les a listés : elle ouvre
 * souvent quelques semaines plus tard, et leur audience restait à zéro pour
 * toujours. Dix par jour, les plus anciennement relus d'abord.
 */
async function findLateChannels(supabase: ServiceClient, apiKey: string): Promise<void> {
  const { data } = await supabase
    .from('debut_candidates')
    .select('id, fandom_pageid, payload')
    .eq('status', 'pending')
    .is('payload->ytVerified->>channelId', null)
    .not('payload->>name', 'is', null)
    .order('payload->audience->>readAt', { ascending: true, nullsFirst: true })
    .limit(SILENT_PER_RUN)
  for (const row of data ?? []) {
    const { infobox, blocked } = await fetchInfobox(row.fandom_pageid)
    if (blocked) return
    const ytVerified =
      infobox?.youtubeHandle && (await verifyYouTubeHandle(infobox.youtubeHandle, apiKey))
    const payload = {
      ...(row.payload as unknown as DebutCandidatePayload),
      ...(ytVerified ? { ytVerified, youtubeHandle: infobox.youtubeHandle } : {}),
      ...(infobox?.debutDate ? { debutDate: infobox.debutDate } : {}),
      audience: { subs: ytVerified ? ytVerified.subs : 0, readAt: new Date().toISOString() },
    }
    await supabase
      .from('debut_candidates')
      .update({ payload: payload as unknown as Json })
      .eq('id', row.id)
  }
}

export async function ingestDebuts(
  supabase: ServiceClient,
  opts: { youtubeKey?: string; nowMs?: number } = {},
): Promise<DebutIngestResult> {
  const nowMs = opts.nowMs ?? Date.now()
  const result: DebutIngestResult = {
    scanned: 0,
    newPages: 0,
    created: [],
    pending: [],
    dismissed: 0,
    blocked: false,
    errors: [],
  }

  if (opts.youtubeKey) {
    // Les chaînes d'abord : une ouverte hier peut suffire à entrer aujourd'hui.
    await findLateChannels(supabase, opts.youtubeKey)
      .then(() => addThoseWhoGrew(supabase, opts.youtubeKey!, result))
      .catch((e: unknown) => {
        result.errors.push(`relecture des candidats : ${String(e)}`)
      })
  }

  // Année courante KST (+ rollover : dès novembre, on surveille aussi N+1) ET
  // BACKFILL des 3 années passées : la découverte était forward-only, donc les
  // groupes actifs/populaires débutés 2023-2025 (RESCENE, PLAVE, UNIS, NEXZ)
  // n'étaient JAMAIS atteints (leur Category:{année}_debuts n'était pas scannée).
  // Idempotent (fandom_pageid), borné par MAX_PARSES_PER_RUN ; le seuil de
  // popularité (ci-dessous) écarte les nugu de ces cohortes.
  const kstYear = new Date(nowMs + 9 * 3600_000).getUTCFullYear()
  const kstMonth = new Date(nowMs + 9 * 3600_000).getUTCMonth() + 1
  const years = [
    ...new Set([
      kstYear - 3,
      kstYear - 2,
      kstYear - 1,
      kstYear,
      ...(kstMonth >= 11 ? [kstYear + 1] : []),
    ]),
  ]

  const members: { pageid: number; title: string }[] = []
  for (const y of years) {
    const cat = await fetchDebutCategory(y)
    if (cat.blocked) {
      result.blocked = true
      return result
    }
    members.push(...cat.members)
  }
  result.scanned = members.length

  const { data: known } = await supabase.from('debut_candidates').select('fandom_pageid')
  const knownIds = new Set((known ?? []).map((k) => k.fandom_pageid))
  const fresh = members.filter((m) => !knownIds.has(m.pageid))
  result.newPages = fresh.length

  if (fresh.length === 0) return result

  const [wikipediaNames, { data: existingGroups }] = await Promise.all([
    fetchWikipediaDebutNames(kstYear),
    supabase.from('groups').select('name'),
  ])
  const knownNames = new Set((existingGroups ?? []).map((g) => normalizeDebutName(g.name)))

  for (const page of fresh.slice(0, MAX_PARSES_PER_RUN)) {
    try {
      const { infobox, blocked } = await fetchInfobox(page.pageid)
      if (blocked) {
        result.blocked = true
        break
      }
      const fandomUrl = `https://kpop.fandom.com/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`

      // Pas d'infobox musicale (page membre/chanson) ou déjà en base → écarté.
      if (!infobox || !infobox.name || knownNames.has(normalizeDebutName(infobox.name))) {
        await supabase.from('debut_candidates').insert({
          fandom_pageid: page.pageid,
          page_title: page.title,
          status: 'dismissed',
          decided_at: new Date().toISOString(),
          payload: {
            reason: !infobox || !infobox.name ? 'no-infobox' : 'already-in-db',
          } as Json,
        })
        result.dismissed++
        continue
      }

      const ytVerified =
        infobox.youtubeHandle && opts.youtubeKey
          ? await verifyYouTubeHandle(infobox.youtubeHandle, opts.youtubeKey)
          : null
      const imageUrl = infobox.imageFile ? await resolveImageUrl(infobox.imageFile) : null

      const payload: DebutCandidatePayload = {
        name: infobox.name,
        debutDate: infobox.debutDate,
        label: infobox.label,
        members: infobox.members,
        youtubeHandle: infobox.youtubeHandle,
        instagram: infobox.instagram,
        imageUrl,
        wikipediaListed: wikipediaNames.has(normalizeDebutName(infobox.name)),
        ytVerified,
        fandomUrl,
        kind: infobox.kind,
      }

      // Gate = date concrète ET signal d'AUDIENCE réel : subs YouTube ≥ 10k OU
      // fans Deezer ≥ 5k (décision pure debutGateDecision — testée). On
      // abandonne « label déjà en base » (laissait passer tout nugu d'une
      // major → biais 2026). wikipediaListed reste au payload pour la revue
      // admin mais ne suffit plus. deezerFans est PERSISTÉ dans le payload :
      // la revue admin voit le signal qui a décidé.
      const deezerFanCount = await deezerFans(payload.name)
      payload.deezerFans = deezerFanCount
      const decision = debutGateDecision(payload, deezerFanCount)

      let groupId: string | null = null
      if (decision.autoCreate) {
        const createRes = await createFromPayload(supabase, payload)
        if ('groupId' in createRes) {
          groupId = createRes.groupId
          result.created.push(payload.name)
          // Étapes partiellement échouées (membres, source, event) : visibles
          // en scrape_log — le prochain run/clic admin RESUME (idempotent).
          for (const se of createRes.stepErrors) result.errors.push(`${payload.name}: ${se}`)
        } else {
          result.errors.push(`${payload.name}: ${createRes.error}`)
          result.pending.push(payload.name)
        }
      } else {
        result.pending.push(payload.name)
      }

      await supabase.from('debut_candidates').insert({
        fandom_pageid: page.pageid,
        page_title: page.title,
        status: groupId ? 'created' : 'pending',
        group_id: groupId,
        decided_at: groupId ? new Date().toISOString() : null,
        payload: payload as unknown as Json,
      })
    } catch (e) {
      result.errors.push(`${page.title}: ${String(e)}`)
    }
  }

  return result
}

/**
 * Enrichissement MÉDIA immédiat d'un groupe/soliste fraîchement créé (retour
 * Rudy 2026-08-20 : « je veux littéralement tout voir sur sa page, MVs y
 * compris ») : sans ça, un artiste créé depuis /admin attendait le
 * cron quotidien (source présente) ou le discover du lundi (sans source) —
 * page vide pendant des jours. Appelé en `after()` par les actions admin.
 *
 * - Source(s) YouTube déjà posée(s) → backfill immédiat (maxPages 10 ≈ 500
 *   uploads : l'historique d'un nouveau groupe tient largement dedans).
 * - Aucune source → découverte de chaîne ciblée + seed/backfill (mêmes gates
 *   que le cron discover : ≥2 MVs title-matchés, anti-homonyme).
 */
export async function enrichNewGroupMedia(
  supabase: ServiceClient,
  groupId: string,
  apiKey: string,
): Promise<{ inserted: number; seeded: boolean; units: number; notes: string[] }> {
  const notes: string[] = []
  let inserted = 0
  let seeded = false
  let units = 0

  const { data: group } = await supabase
    .from('groups')
    .select('id, name, confidence, debut_date, name_aliases, agency')
    .eq('id', groupId)
    .single()
  if (!group) return { inserted, seeded, units, notes: ['groupe introuvable'] }

  const { data: sources } = await supabase
    .from('sources')
    .select('id, url, group_id')
    .eq('group_id', groupId)
    .eq('type', 'youtube_api')

  // Une chaîne trouvée en route apporte aussi son avatar, donc la publication.
  const picture = () =>
    findFirstImage(supabase, groupId, apiKey).catch((e: unknown) => {
      notes.push(String(e))
      return false
    })

  if (sources && sources.length > 0) {
    for (const source of sources) {
      try {
        // group_id non-null garanti par le .eq du select — le typegen ne le sait pas.
        const res = await scrapeGroup({ ...source, group_id: groupId }, apiKey, supabase, {
          maxPages: 10,
        })
        inserted += res.inserted
        units += res.units
      } catch (e) {
        notes.push(`scrape ${source.url}: ${String(e)}`)
      }
    }
    await picture()
    return { inserted, seeded, units, notes }
  }

  try {
    const discovery = await discoverChannelsForGroup(group, apiKey)
    units += discovery.units
    for (const candidate of discovery.candidates) {
      const res = await seedAndBackfillChannel(supabase, group, candidate, apiKey)
      if ('units' in res) units += res.units
      if (res.seeded) {
        seeded = true
        inserted += res.backfilled
        break
      }
      notes.push(`${candidate.channelTitle}: ${res.reason}`)
    }
  } catch (e) {
    notes.push(`discover: ${String(e)}`)
  }
  await picture()
  return { inserted, seeded, units, notes }
}
