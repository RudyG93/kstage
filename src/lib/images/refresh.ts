// Les bandeaux et les portraits à jour. Appelé par le robot Images
// (/api/cron/refresh-images) ; l'image de chaque artiste, elle, vient de `group-image.ts`.
//
//   1. groups.banner_yt_url  ← bannière de SA chaîne YouTube, jamais celle
//                              d'un label (brandingSettings, '=w2560' = 2560x1440)
//   2. members.photo_url     ← kpop.fandom (MediaWiki API), photos d'ère
//                              courante, self-hostées, rotation par lots
//
// Sources vérifiées live le 2026-07-12 (cf. JOURNAL) : kprofiles est figé
// (~2020), TheAudioDB sert des fanarts 2018-2021, le thumbnail MV hqdefault
// est flou (480x360). Fandom expose un cache-buster `cb=` = clé de changement.

import { isSameArtistName, mentionsArtist } from '@/lib/scrapers/group-match'
import { shapeOf } from '@/lib/images/cloudinary'
import { optimizeImageBuffer } from '@/lib/images/optimize'
import {
  isChosenByHand,
  loadRoster,
  samePerson,
  showsPerson,
  type RosterMember,
} from '@/lib/images/portraits'
import { uploadVerified } from '@/lib/images/upload'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'
import { USER_AGENT } from '@/lib/user-agent'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]/g, '')

// Groupe parent (pour le titre fandom désambiguïsé) des solistes dont le groupe
// d'origine a quitté le roster → aucune row membre pour le dériver. Clé = slug du
// groupe solo. Étendre au besoin (ex-membres de légendes retirées).
const SOLO_PARENT_FALLBACK: Record<string, string> = {
  taeyeon: "Girls' Generation",
  // Dayoung : sa page fandom est « Dayoung (WJSN) », mais WJSN n'est pas au
  // roster — aucune row membre pour dériver le parent (2026-08-21).
  dayoung: 'WJSN',
}

/**
/**
 * La page retenue désigne-t-elle bien CETTE personne ?
 *
 * Garde indispensable : `pageimage` est l'image PRINCIPALE d'une page, et une
 * page de GROUPE en a toujours une (photo de concept, pochette, logo). Sans
 * cette vérification, « Jaeyoon SF9 » remonte la page « SF9 », catégorisée sous
 * SF9 donc acceptée par la seule garde de catégorie — et les sept membres de
 * SF9 se retrouvent avec le même concept photo (constat prod 2026-08-21 :
 * 210 membres partageaient 78 images).
 *
 * Match par MOTS ENTIERS sur le titre, avec plusieurs formes du nom : les
 * romanisations divergent (« Ahn Yujin » en base, page « An Yujin »), donc on
 * accepte le stage name, le vrai nom, ou le dernier mot du stage name.
 */
function pageIsAboutMember(pageTitle: string, stageName: string, realName: string | null): boolean {
  const needles = [stageName, realName, stageName.split(' ').at(-1) ?? ''].filter(
    (n): n is string => !!n && n.length > 1,
  )
  return needles.some((n) => mentionsArtist(pageTitle, n))
}

/**
 * Repli de résolution par RECHERCHE fandom quand les titres devinés échouent :
 * camelCase (« HeeJin »/« HaSeul »/« JinSoul » LOONA/ARTMS que `titleCase`
 * aplatit), romanisations divergentes, ou qualificateur à casse inattendue.
 * `generator=search` trouve la vraie page en un appel (+ pageimages/categories) ;
 * la garde de catégorie (page catégorisée sous le groupe) écarte les homonymes.
 * Réservé aux membres de GROUPE — un solo n'a pas de catégorie-groupe pour garder.
 */
async function searchFandomPhoto(
  stageName: string,
  groupName: string,
  groupKey: string,
  realName: string | null,
): Promise<string | undefined> {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    generator: 'search',
    gsrsearch: `${stageName} ${groupName}`,
    gsrlimit: '6',
    prop: 'pageimages|categories',
    piprop: 'original',
    pilimit: 'max',
    cllimit: 'max',
  })
  try {
    const res = await fetch(`https://kpop.fandom.com/api.php?${params}`, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    })
    if (!res.ok) return undefined
    const json = (await res.json()) as FandomQueryResponse
    for (const page of Object.values(json.query?.pages ?? {})) {
      if (!page.original?.source) continue
      // Le titre doit désigner la PERSONNE, pas seulement appartenir au groupe.
      if (!page.title || !pageIsAboutMember(page.title, stageName, realName)) continue
      const cats = (page.categories ?? []).map((c) => norm(c.title))
      if (cats.some((c) => c.includes(groupKey))) return page.original.source
    }
  } catch {
    // silencieux : le repli échoue → le membre garde sa photo actuelle
  }
  return undefined
}

// ---------------------------------------------------------------------------
// Phase 1 — bannières larges, depuis la chaîne YouTube de l'artiste
// ---------------------------------------------------------------------------

export interface YtBannersSummary {
  channels: number
  updated: number
  /** Images de groupe posées ou rafraîchies depuis l'avatar de la chaîne. */
  avatars: number
  /** Groupes dont TOUTES les chaînes sont partagées (label) : pas de bannière. */
  sharedOnly: number
  units: number
}

interface BrandingItem {
  id: string
  snippet?: { title?: string; thumbnails?: { high?: { url?: string } } }
  brandingSettings?: { image?: { bannerExternalUrl?: string } }
}

const YT_AVATAR_RE = /^https:\/\/yt3\.(?:ggpht|googleusercontent)\.com\//

/**
 * Avatar de la chaîne comme image du groupe, faute de mieux : un groupe sans
 * image n'est pas publié (migration 0079). Remplacé dès son premier clip ; suivi
 * d'ici là, car l'avatar change à chaque comeback.
 *
 * `null` = ne rien écrire. Le nom de la chaîne doit être celui du groupe : une
 * chaîne de label donnerait son logo (« 카론 유니버스 W » pour Cluez).
 */
export function avatarForGroup(
  group: { name: string; name_aliases: string[] | null; image_url: string | null },
  channel: BrandingItem['snippet'],
): string | null {
  const url = channel?.thumbnails?.high?.url
  if (!url || (group.image_url && !YT_AVATAR_RE.test(group.image_url))) return null
  if (!isSameArtistName(group.name, channel.title ?? '', group.name_aliases ?? [])) return null
  return url === group.image_url ? null : url
}

interface ChannelSource {
  group_id: string | null
  channel_id: string | null
  subscriber_count: number | null
}

/**
 * Pur : la chaîne qui donne son bandeau à chaque artiste, la plus suivie d'abord. Celle que se
 * partagent plusieurs groupes est celle d'un label (SMTOWN, HYBE LABELS) : elle ne montre aucun
 * d'eux. Un soliste qui lit la chaîne de son groupe ne la lui prend pas : Jisoo sur celle de
 * BLACKPINK. Sans cette distinction, le bandeau de 53 groupes ne changeait plus depuis que leurs
 * membres ont leur page (2026-12-31).
 */
function bannerChannels(
  sources: readonly ChannelSource[],
  soloists: ReadonlySet<string>,
): Map<string, string> {
  const ownersOf = new Map<string, Set<string>>()
  for (const { group_id, channel_id } of sources)
    if (group_id && channel_id)
      ownersOf.set(channel_id, (ownersOf.get(channel_id) ?? new Set()).add(group_id))
  const ownerOf = (channel: string): string | undefined => {
    const all = [...(ownersOf.get(channel) ?? [])]
    const bands = all.filter((id) => !soloists.has(id))
    const owners = bands.length > 0 ? bands : all
    return owners.length === 1 ? owners[0] : undefined
  }

  const best = new Map<string, string>()
  for (const { group_id, channel_id } of sources.toSorted(
    (a, b) => (b.subscriber_count ?? 0) - (a.subscriber_count ?? 0),
  ))
    if (group_id && channel_id && !best.has(group_id) && ownerOf(channel_id) === group_id)
      best.set(group_id, channel_id)
  return best
}

/** La bande du milieu, celle qu'un ordinateur montre sur YouTube. */
const DESKTOP_BAND = '-fcrop64=1,00005a57ffffa5a8'

/** Le bandeau d'une chaîne, sans ses bandes unies ; `null` si elle n'en a pas, ou s'il est vide. */
async function bannerFrom(
  channel: BrandingItem | undefined,
  current: string | null,
): Promise<string | null> {
  const raw = channel?.brandingSettings?.image?.bannerExternalUrl
  if (!raw) return null
  if (current?.startsWith(`${raw}=`)) return current
  const whole = `${raw}=w2560`
  const shape = await shapeOf(whole)
  if (shape === 'blank') return null
  return shape === 'strip' ? `${whole}${DESKTOP_BAND}` : whole
}

export async function refreshYtBanners(
  supabase: ServiceClient,
  apiKey: string,
): Promise<YtBannersSummary> {
  const [sources, groups] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('sources')
        .select('id, group_id, channel_id, subscriber_count')
        .eq('type', 'youtube_api')
        .not('group_id', 'is', null)
        .not('channel_id', 'is', null)
        .order('id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('groups')
        .select('id, name, name_aliases, image_url, banner_yt_url, is_solo')
        .order('id')
        .range(from, to),
    ),
  ])
  const soloists = new Set(groups.filter(({ is_solo }) => is_solo).map(({ id }) => id))
  const bestChannelByGroup = bannerChannels(sources, soloists)
  const withoutChannel = new Set(
    sources.flatMap(({ group_id }) =>
      group_id && !bestChannelByGroup.has(group_id) ? [group_id] : [],
    ),
  )
  const groupById = new Map(groups.map((g) => [g.id, g]))

  const groupByChannel = new Map([...bestChannelByGroup].map(([id, channel]) => [channel, id]))
  const channelIds = [...groupByChannel.keys()]
  const summary: YtBannersSummary = {
    channels: channelIds.length,
    updated: 0,
    avatars: 0,
    sharedOnly: withoutChannel.size,
    units: 0,
  }

  for (let i = 0; i < channelIds.length; i += 50) {
    const batch = channelIds.slice(i, i + 50)
    summary.units++
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=brandingSettings,snippet&id=${batch.join(',')}&key=${apiKey}`,
    )
    if (!res.ok) {
      console.error(`refresh-images banners: channels.list HTTP ${res.status}`)
      continue
    }
    const { items = [] } = (await res.json()) as { items?: BrandingItem[] }
    // Cinquante chaînes fermées d'un coup : c'est YouTube qui ne répond pas.
    if (items.length === 0) continue
    for (const channel of batch) {
      const group = groupById.get(groupByChannel.get(channel) ?? '')
      if (!group) continue
      // Chaîne fermée : YouTube ne la rend plus, et son bandeau ne s'affiche plus non plus.
      const item = items.find(({ id }) => id === channel)
      const banner = await bannerFrom(item, group.banner_yt_url)
      const patch: { banner_yt_url?: string | null; image_url?: string } = {}
      if (banner !== group.banner_yt_url) patch.banner_yt_url = banner
      const avatar = avatarForGroup(group, item?.snippet)
      if (avatar) patch.image_url = avatar
      if (Object.keys(patch).length === 0) continue

      const { error: upErr } = await supabase.from('groups').update(patch).eq('id', group.id)
      if (upErr) {
        console.error(`refresh-images chaîne ${group.name}: ${upErr.message}`)
        continue
      }
      if (patch.banner_yt_url !== undefined) summary.updated++
      if (patch.image_url) summary.avatars++
    }
  }

  // Un bandeau sans chaîne vient d'une chaîne qu'on lui a retirée : Kevin, de THE BOYZ, montrait
  // le décor de western d'un homonyme.
  const orphans = groups.filter(
    ({ id, banner_yt_url }) => banner_yt_url && !bestChannelByGroup.has(id),
  )
  if (orphans.length > 0) {
    const { error } = await supabase
      .from('groups')
      .update({ banner_yt_url: null })
      .in(
        'id',
        orphans.map(({ id }) => id),
      )
    if (error) throw new Error(`bandeaux sans chaîne : ${error.message}`)
    summary.updated += orphans.length
  }
  return summary
}

// ---------------------------------------------------------------------------
// Phase 2 — photos membres, kpop.fandom (MediaWiki), rotation par lots
// ---------------------------------------------------------------------------

export interface MemberPhotosSummary {
  checked: number
  updated: number
  misses: number
  /** Échecs PAR MEMBRE (téléchargement / optimisation / upload). */
  failures: number
  /**
   * Téléchargements REFUSÉS (403) : Fandom ne veut pas donner ses images à notre
   * robot. Ce n'est pas une panne à réparer, c'est une réponse à respecter.
   */
  refused: number
  /** Première de ces erreurs, pour diagnostiquer sans accès aux logs Vercel. */
  firstError: string | null
  /** Appels MediaWiki qui ont JETÉ (réseau, DNS, TLS) — par lot de 5 membres. */
  batchFailures: number
  /** Réponses MediaWiki non-2xx autres que 403 (503 Cloudflare, 429, 500). */
  apiErrors: number
  /** Photos écartées : déjà portées par un autre membre, ou fichier au nom d'un
      autre, d'un groupe ou d'une pochette. Un portrait est à une seule personne. */
  sharedRejected: number
  /** api.php inaccessible (Cloudflare ?) : phase à re-router si persistant. */
  apiBlocked: boolean
}

/** Après autant de refus sans un seul succès, on cesse de demander jusqu'au lendemain. */
const MAX_REFUSALS = 5

/** Sous ce nombre d'échecs, un run sans aucun succès peut être un hasard. */
const MIN_FAILURES_FOR_OUTAGE = 5

/**
 * La phase photos est-elle en PANNE ? L'ancien critère (`failures > checked / 2`)
 * comparait les échecs aux membres examinés, or la plupart n'ont rien à
 * télécharger : du 2026-09-12 au 2026-12-23, chaque téléchargement a échoué et
 * chaque run a été noté `ok`. Ce qui compte : aucun succès parmi les tentatives.
 */
export function photosBroken(p: MemberPhotosSummary): boolean {
  return (
    p.apiBlocked ||
    p.batchFailures > 0 ||
    p.apiErrors > 0 ||
    (p.failures >= MIN_FAILURES_FOR_OUTAGE && p.updated === 0) ||
    (p.checked > 0 && p.failures > p.checked / 2)
  )
}

interface FandomQueryResponse {
  query?: {
    normalized?: { from: string; to: string }[]
    redirects?: { from: string; to: string }[]
    pages?: Record<
      string,
      {
        title?: string
        original?: { source?: string }
        categories?: { title: string }[]
      }
    >
  }
}

const PHOTO_BUCKET = 'member-photos'

/**
 * `photo_source_key` → id du membre qui la porte, pour TOUT le roster.
 *
 * Sert à refuser d'écrire une image dÉJÀ portée par quelqu'un d'autre. Fandom
 * expose `pageimage` = image PRINCIPALE de la page ; quand la page d'un membre
 * n'a pas de portrait, c'est la photo de groupe (ou la pochette, ou le logo de
 * l'émission) qui remonte. Constat prod du 2026-08-21 : **210 membres sur 1 248
 * partageaient 78 images** — les 7 SF9 affichaient tous le même concept photo,
 * les 5 FANTASY BOYS le logo de leur émission. Un portrait n'appartient qu'à
 * une personne : c'est l'invariant, et il ne coûte qu'un Set.
 */
interface PhotoOwner {
  /** Identité de PERSONNE : `canonical_id` quand il existe, sinon l'id de row. */
  identity: string
  nameKey: string
}

function photoOwnersOf(roster: readonly RosterMember[]): Map<string, PhotoOwner> {
  return new Map(
    roster.flatMap((m) =>
      m.photo_source_key
        ? [
            [
              m.photo_source_key,
              { identity: m.canonical_id ?? m.id, nameKey: norm(m.stage_name) },
            ] as const,
          ]
        : [],
    ),
  )
}

/**
 * Deux rows peuvent légitimement porter la même image : c'est la MÊME personne
 * sous deux appartenances (DK figure dans Seventeen ET dans l'unit DK X
 * Seungkwan). On l'accepte via `canonical_id`, et à défaut via l'égalité du nom
 * de scène — tous les doublons de personne n'ont pas encore leur lien canonique
 * (check `duplicate_person_candidates`). Deux homonymes de groupes différents
 * ne peuvent pas déclencher ce repli : il faudrait que leurs pages fandom
 * pointent la même image.
 */
function isSamePerson(owner: PhotoOwner, identity: string, nameKey: string): boolean {
  return owner.identity === identity || owner.nameKey === nameKey
}

/** Membres actifs SANS photo, les plus anciennement vérifiés d'abord. */
async function selectPhotolessMembers(supabase: ServiceClient, limit: number) {
  const { data, error } = await supabase
    .from('members')
    .select(
      'id, canonical_id, stage_name, real_name, photo_url, photo_source_key, groups!inner(name, slug, is_solo)',
    )
    .is('photo_url', null)
    .eq('status', 'active')
    .order('photo_checked_at', { ascending: true, nullsFirst: true })
    .limit(limit)
  if (error) throw new Error(`members select (missing): ${error.message}`)
  return data ?? []
}

export async function refreshMemberPhotos(
  supabase: ServiceClient,
  opts: { batch?: number; staleOnly?: boolean; groupId?: string } = {},
): Promise<MemberPhotosSummary> {
  const batchSize = opts.batch ?? 100
  // `staleOnly` : ne traiter que les membres JAMAIS sourcés fandom
  // (photo_source_key null) — ils gardent une vieille photo → incohérence d'ère
  // intra-groupe (Kim Chaewon vs le reste de LE SSERAFIM, Heejin/Haseul vs ARTMS).
  // Le runner one-off l'active pour combler toute la classe en un passage ; le
  // cron quotidien garde la rotation normale par ancienneté de vérification.
  let mq = supabase
    .from('members')
    .select(
      'id, canonical_id, stage_name, real_name, photo_url, photo_source_key, groups!inner(name, slug, is_solo)',
    )
  if (opts.staleOnly) mq = mq.is('photo_source_key', null)
  // Ciblage d'un groupe précis : photos immédiates à la création (round
  // 2026-07-18 — un nouveau groupe attendait la rotation ~100/j, avatars vides).
  if (opts.groupId) mq = mq.eq('group_id', opts.groupId)
  // PRIORITÉ AUX MEMBRES SANS PHOTO (retour Rudy 2026-08-21). La rotation par
  // ancienneté seule les laissait au fond de la file : le bouton « Relancer la
  // résolution photos » rendait « 0 photos résolues » alors qu'un passage ciblé
  // sur le même groupe en récupérait 5 sur 5 (BADVILLAIN — leurs pages fandom
  // existent). Une photo MANQUANTE est un trou visible ; une photo vieille de
  // deux jours ne l'est pas : les sans-photo passent donc d'abord, le reste de
  // la rotation remplit le budget restant.
  // ⚠ Ne JAMAIS réutiliser `mq` pour cette requête-ci : PostgrestFilterBuilder
  // MUTE l'objet (`is()` fait un `searchParams.append` puis `return this`).
  // Écrit ainsi le 2026-08-21 (14f5cd7), le `photo_url=is.null` restait collé
  // sur `mq` et repartait avec la rotation — `--stale` exécutait alors
  // `photo_source_key IS NULL AND photo_url IS NULL` (intersection vide depuis
  // que plus aucun membre actif n'est sans photo), donc l'outil de rattrapage
  // des photos d'ère était mort silencieusement.
  const missing =
    opts.groupId || opts.staleOnly ? [] : await selectPhotolessMembers(supabase, batchSize)

  const remaining = Math.max(0, batchSize - missing.length)
  const { data: rotation, error } = await mq
    .order('photo_checked_at', { ascending: true, nullsFirst: true })
    .limit(remaining)
  if (error) throw new Error(`members select: ${error.message}`)
  const seen = new Set(missing.map((m) => m.id))
  const members = [...missing, ...(rotation ?? []).filter((m) => !seen.has(m.id))]
  const roster = await loadRoster(supabase)
  const photoOwners = photoOwnersOf(roster)

  const summary: MemberPhotosSummary = {
    checked: 0,
    updated: 0,
    misses: 0,
    failures: 0,
    refused: 0,
    firstError: null,
    batchFailures: 0,
    apiErrors: 0,
    sharedRejected: 0,
    apiBlocked: false,
  }
  const now = new Date().toISOString()

  // Titre fandom conventionnel : « Stage Name (nom du groupe) » — vérifié sur
  // « Karina (aespa) », « Soyeon (i-dle) ». MediaWiki est SENSIBLE À LA CASSE
  // après la 1re lettre (« NingNing » ≠ page « Ningning » → 362 misses au
  // premier passage, classe repérée par Rudy sur aespa) : on demande aussi la
  // variante Title-case. Les misses gardent leur photo actuelle (self-host
  // kprofiles) et sortent de la rotation jusqu'au tour suivant.
  // Convention fandom réelle (sondée le 2026-07-13) : le qualificatif
  // « (groupe) » n'existe QUE s'il y a collision de noms sur le wiki —
  // « Karina (aespa) » mais « Ningning », « An Yujin », « Jang Wonyoung »,
  // « Leeseo » au nom NU. On tente donc aussi le nom nu pour les membres de
  // groupes, mais un hit nu n'est accepté que si les CATÉGORIES de la page
  // confirment le groupe (sans ça, une rookie sans page hériterait de la
  // photo d'une homonyme célèbre).
  const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
  // Title-case mot-à-mot : « KANG DANIEL » → « Kang Daniel » (le titleCase simple
  // donne « Kang daniel », faux — MediaWiki est casse-sensible après la 1re lettre).
  const wordTitleCase = (s: string) =>
    s
      .split(' ')
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
      .join(' ')

  // Les groupes d'un soliste : sa page Fandom porte souvent leur nom (« Jisoo (BLACKPINK) »), et
  // le nom nu mène à une page d'homonymes. Par sa fiche, jamais par son nom : le Chen d'EXO a
  // reçu la photo de « Chen (AM8IC) ».
  const soloParents = new Map<string, string[]>()
  const solos = members.flatMap((m) => (m.groups.is_solo ? [m.id] : []))
  if (solos.length > 0) {
    const { data: memberships } = await supabase
      .from('members')
      .select('canonical_id, groups!inner(name)')
      .in('canonical_id', solos)
    for (const { canonical_id, groups } of memberships ?? []) {
      soloParents.set(canonical_id!, [...(soloParents.get(canonical_id!) ?? []), groups.name])
    }
  }

  type Target = NonNullable<typeof members>[number] & { fandomTitles: string[] }
  const targets: Target[] = (members ?? []).map((m) => {
    // Candidats real_name : la page fandom porte parfois le VRAI nom plutôt
    // que le stage_name — « Sakura » → page « Miyawaki Sakura ». Le nom nu
    // real_name reste soumis à la garde de catégorie (comme stage_name nu).
    const rn = m.real_name?.trim()
    const realCands =
      rn && rn.toLowerCase() !== m.stage_name.toLowerCase()
        ? m.groups.is_solo
          ? [rn, titleCase(rn)]
          : [rn, titleCase(rn), `${rn} (${m.groups.name})`]
        : []
    return {
      ...m,
      fandomTitles: [
        ...new Set(
          m.groups.is_solo
            ? // Soliste : candidats DÉSAMBIGUÏSÉS d'abord (page exacte, sûre face
              // aux homonymes) puis « (singer) », puis le nom nu en repli.
              [
                ...[
                  ...(soloParents.get(m.id) ?? []),
                  // Repli pour les solistes dont le groupe parent a quitté le
                  // roster (Taeyeon/SNSD retiré) → pas de row membre pour dériver
                  // le parent.
                  ...(SOLO_PARENT_FALLBACK[m.groups.slug]
                    ? [SOLO_PARENT_FALLBACK[m.groups.slug]]
                    : []),
                ].flatMap((p) => [
                  `${m.stage_name} (${p})`,
                  `${m.stage_name} (${p.toUpperCase()})`,
                ]),
                // « (singer) » en title-case mot-à-mot : le wiki écrit
                // « Yena (singer) » alors que la DB stocke « YENA ».
                `${wordTitleCase(m.stage_name)} (singer)`,
                `${m.stage_name} (singer)`,
                wordTitleCase(m.stage_name),
                m.stage_name,
                titleCase(m.stage_name),
                ...realCands,
              ]
            : [
                `${m.stage_name} (${m.groups.name})`,
                `${titleCase(m.stage_name)} (${m.groups.name})`,
                // Le wiki met parfois le qualificateur en CAPITALES
                // (« Kim Chaewon (LE SSERAFIM) ») alors que la DB stocke
                // « Le Sserafim ». MediaWiki n'insensibilise que la 1re lettre
                // du titre, pas le qualificateur → on demande la variante upper.
                `${m.stage_name} (${m.groups.name.toUpperCase()})`,
                m.stage_name,
                titleCase(m.stage_name),
                // « Ahn Yujin » vs page « An Yujin » (romanisations) : la
                // redirection « Yujin (IVE) » existe — dernier mot + groupe.
                ...(m.stage_name.includes(' ')
                  ? [`${titleCase(m.stage_name.split(' ').at(-1)!)} (${m.groups.name})`]
                  : []),
                ...realCands,
              ],
        ),
      ],
    }
  })

  // 5 membres/appel : jusqu'à ~9 titres chacun (real_name + variante upper du
  // qualificateur inclus) → 45, sous la limite MediaWiki de 50 titres/requête.
  for (let i = 0; i < targets.length; i += 5) {
    const batch = targets.slice(i, i + 5)
    const titles = batch.flatMap((t) => t.fandomTitles).join('|')
    // La réponse est PAGINÉE dès que categories/pageimages dépassent leurs
    // limites (pilimit, cllimit) : sans suivre `continue`, une partie des
    // pages arrive sans image (Ningning). On merge toutes les tranches.
    const data: FandomQueryResponse = { query: { normalized: [], redirects: [], pages: {} } }
    try {
      let cont: Record<string, string> = {}
      for (let hop = 0; hop < 6; hop++) {
        const params = new URLSearchParams({
          action: 'query',
          format: 'json',
          redirects: '1',
          prop: 'pageimages|categories',
          piprop: 'original',
          pilimit: 'max',
          cllimit: 'max',
          titles,
          ...cont,
        })
        const res = await fetch(`https://kpop.fandom.com/api.php?${params}`, {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        })
        if (!res.ok) {
          // Un non-2xx qui n'est pas 403 n'incrémentait RIEN : une panne
          // MediaWiki (503, 429, 500) sortait de la boucle en silence, les
          // 100 membres du lot repartaient avec `photo_checked_at` rafraîchi
          // et le run était logué `ok`.
          if (res.status === 403) summary.apiBlocked = true
          else summary.apiErrors++
          console.error(`refresh-images fandom: HTTP ${res.status}`)
          break
        }
        const slice = (await res.json()) as FandomQueryResponse & {
          continue?: Record<string, string>
        }
        data.query!.normalized!.push(...(slice.query?.normalized ?? []))
        data.query!.redirects!.push(...(slice.query?.redirects ?? []))
        for (const [pid, page] of Object.entries(slice.query?.pages ?? {})) {
          const cur = data.query!.pages![pid]
          data.query!.pages![pid] = {
            ...cur,
            ...page,
            original: page.original ?? cur?.original,
            categories: [...(cur?.categories ?? []), ...(page.categories ?? [])],
          }
        }
        if (!slice.continue) break
        cont = slice.continue
      }
    } catch (e) {
      // Compté séparément de `failures` (par MEMBRE) : mélanger les deux
      // granularités rendait le seuil `failures > checked / 2` inatteignable.
      summary.batchFailures++
      console.error(`refresh-images fandom batch: ${e instanceof Error ? e.message : String(e)}`)
    }

    // Résolution titre demandé → titre de page (normalisations + redirects).
    const forward = new Map<string, string>()
    for (const n of data?.query?.normalized ?? []) forward.set(n.from, n.to)
    for (const r of data?.query?.redirects ?? []) {
      forward.set(r.from, r.to)
      // chaîne normalisé → redirigé
      for (const [from, to] of forward) if (to === r.from) forward.set(from, r.to)
    }
    const finalTitle = (requested: string) => {
      let t = requested
      for (let hops = 0; hops < 3; hops++) {
        const next = forward.get(t)
        if (!next) break
        t = next
      }
      return norm(t)
    }
    const pageByTitle = new Map<string, { source: string; categories: string[]; title: string }>()
    for (const page of Object.values(data?.query?.pages ?? {})) {
      if (page.title && page.original?.source)
        pageByTitle.set(norm(page.title), {
          source: page.original.source,
          categories: (page.categories ?? []).map((c) => c.title),
          // Titre BRUT conservé : `norm()` écrase les frontières de mots, dont
          // la garde « la page désigne-t-elle la personne ? » a besoin.
          title: page.title,
        })
    }

    for (const m of batch) {
      // Override admin : une photo posée manuellement (éditeur /admin/content,
      // photo_source_key='admin') n'est jamais écrasée par le cron fandom.
      if (isChosenByHand(m.photo_source_key)) continue
      summary.checked++
      const groupKey = norm(m.groups.name)
      let source = m.fandomTitles
        .map((t) => {
          const hit = pageByTitle.get(finalTitle(t))
          if (!hit) return undefined
          // La page RÉSOLUE doit désigner la personne. `finalTitle` suit les
          // redirections : un titre désambiguïsé « X (Groupe) » qui redirige
          // vers la page du GROUPE ne subissait aucune garde (seuls les titres
          // nus passaient par la vérification de catégorie) et rapportait le
          // concept photo du groupe.
          if (!pageIsAboutMember(hit.title, m.stage_name, m.real_name)) return undefined
          // Titre NU d'un membre de groupe : exiger EN PLUS la catégorie du
          // groupe — elle départage les homonymes inter-groupes.
          const bare = !t.includes('(')
          if (bare && !m.groups.is_solo && !hit.categories.some((c) => norm(c).includes(groupKey)))
            return undefined
          return hit.source
        })
        .find((s): s is string => !!s)
      // Repli recherche fandom pour les membres de groupe encore non sourcés
      // (stale) : rattrape le camelCase/romanisations que les titres devinés
      // ratent (Heejin/Haseul ARTMS). Borné aux stale pour limiter les appels.
      if (!source && !m.groups.is_solo && !m.photo_source_key) {
        source = await searchFandomPhoto(m.stage_name, m.groups.name, groupKey, m.real_name)
      }
      // Image déjà portée par un AUTRE membre : c'est une photo de groupe, une
      // pochette ou un logo, pas un portrait. Mieux vaut pas de photo qu'une
      // grille où sept visages sont identiques.
      const owner = source ? photoOwners.get(source) : undefined
      if (source && owner && !isSamePerson(owner, m.canonical_id ?? m.id, norm(m.stage_name))) {
        summary.sharedRejected++
        // Nom de FICHIER wikia (« .../images/7/75/<fichier>/revision/latest?cb= »)
        // et non le dernier segment, qui vaut toujours « latest?cb=… ».
        console.error(
          `refresh-images shared photo ${m.groups.slug}/${m.stage_name}: ${
            /\/images\/[^/]+\/[^/]+\/([^/]+)/.exec(source)?.[1] ?? source
          }`,
        )
        source = undefined
      }
      // L'image principale d'une page n'est pas toujours celle de la personne : la
      // page de Rosé a rendu un fichier au nom de Jennie. Le nom du fichier tranche.
      const self = roster.find((other) => other.id === m.id)
      const others = roster.filter(
        (other) => self && other.group_id === self.group_id && !samePerson(other, self),
      )
      if (source && !showsPerson(source, m, others)) {
        summary.sharedRejected++
        source = undefined
      }
      if (!source) {
        summary.misses++
        await supabase.from('members').update({ photo_checked_at: now }).eq('id', m.id)
        continue
      }
      if (source === m.photo_source_key) {
        await supabase.from('members').update({ photo_checked_at: now }).eq('id', m.id)
        continue
      }
      // Nouvelle photo (ou jamais sourcée fandom) : self-host puis bascule.
      try {
        const dl = await fetch(source, { headers: { 'User-Agent': USER_AGENT } })
        if (dl.status === 403) {
          summary.refused++
          if (summary.refused >= MAX_REFUSALS && summary.updated === 0) return summary
          continue
        }
        const type = dl.headers.get('content-type')?.split(';')[0].trim() ?? ''
        if (!dl.ok || !type.startsWith('image/')) throw new Error(`HTTP ${dl.status} ${type}`)
        const bytes = await dl.arrayBuffer()
        if (bytes.byteLength < 1024) throw new Error('image trop petite')
        // Les originaux fandom peuvent peser >10 Mo (cas SuA 17 Mo) : toujours
        // normaliser (≤800 px, webp) avant le bucket — Cloudinary fetch refuse
        // les sources trop lourdes et l'avatar s'affiche cassé.
        const optimized = await optimizeImageBuffer(bytes)
        const path = `${m.id}.webp`
        const up = await uploadVerified(supabase, PHOTO_BUCKET, path, optimized)
        if (!up.ok) throw new Error(up.error)
        const { data: pub } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path)
        // `?v=cb` : upsert = même chemin, le CDN servirait l'ancienne version.
        const cb = /[?&]cb=(\d+)/.exec(source)?.[1] ?? String(bytes.byteLength)
        const { error: dbErr } = await supabase
          .from('members')
          .update({
            photo_url: `${pub.publicUrl}?v=${cb}`,
            photo_source_key: source,
            photo_credit: null,
            photo_checked_at: now,
          })
          .eq('id', m.id)
        if (dbErr) throw new Error(dbErr.message)
        // Revendique la clé pour la suite du run : sans ça, les cinq membres
        // d'un même lot pourraient tous prendre la même photo de groupe avant
        // que la base ne l'ait enregistrée pour le premier.
        photoOwners.set(source, {
          identity: m.canonical_id ?? m.id,
          nameKey: norm(m.stage_name),
        })
        summary.updated++
      } catch (e) {
        summary.failures++
        summary.firstError ??= `${m.groups.slug}/${m.stage_name}: ${String(e)}`.slice(0, 200)
        console.error(`refresh-images photo ${m.groups.slug}/${m.stage_name}: ${String(e)}`)
        await supabase.from('members').update({ photo_checked_at: now }).eq('id', m.id)
      }
      await sleep(150)
    }
  }
  return summary
}
