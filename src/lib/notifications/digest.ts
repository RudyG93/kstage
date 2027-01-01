// Construction du digest — logique pure et testable (aucun I/O).
// Le cron fournit abonnements + follows + events de la fenêtre, on produit
// un message par abonnement dont le user suit ≥1 groupe ayant ≥1 event.
// Deux éditions : 'daily' (fenêtre 48 h) et 'weekly' (lundi, fenêtre 7 j,
// titre « Your k-pop week ») — le choix de l'édition vient du cron.

import { birthdayLabel } from '@/lib/events/anniversaries'
import { eventZone, localDayKey } from '@/lib/events/date'
import { withPushSrc } from './push-url'
import { passesConfidenceGate, coveredByComebackAlert } from './comebacks'
import type { Translate } from '@/lib/i18n/translate'
import { translatorFor } from '@/lib/i18n/dictionaries'
import { INTL_LOCALES } from '@/lib/i18n/config'
import { dateFormat } from '@/lib/i18n/formats'
import { isInCountryOf } from '@/lib/i18n/country'

export type DigestSubscription = {
  userId: string
  endpoint: string
  p256dh: string
  auth: string
}

export type DigestFollow = { userId: string; groupId: string }

export type DigestEvent = {
  groupId: string
  title: string
  startAt: string
  groupName?: string | null
  // Sert à agréger les music shows par épisode dans le payload (optionnel :
  // les anciens appelants/tests sans type gardent le comportement historique).
  type?: string | null
  // confirmed | tentative — projeté pour la politique « pas d'alerte à heure
  // précise sur une date sans heure » ; le digest ne cite aucune
  // heure, tous les statuts non-cancelled y sont légitimes.
  status?: string | null
  // Tier de confiance du groupe + type de source — mêmes
  // règles que le push (cf. passesConfidenceGate). Absents = historique.
  confidence?: 'verified' | 'monitored' | 'candidate' | null
  sourceType?: string | null
  /** Un concert : où il a lieu. */
  city?: string | null
  country?: string | null
}

type DigestPayload = {
  title: string
  body: string
  url: string
  tag?: string
  actions?: { action: string; title: string }[]
}
export type DigestMessage = { subscription: DigestSubscription; payload: DigestPayload }
export type DigestEdition = 'daily' | 'weekly'

const MAX_LISTED = 3

/**
 * Entrées du digest : un même music show posé sur N groupes (title+startAt
 * identiques) devient UNE entrée « Music Bank (5 artists) » au lieu de N
 * lignes redondantes — même logique que foldEvents à l'affichage.
 * Chaque entrée garde son startAt ET sa sémantique (type/status) pour
 * l'étiquette de jour : un anniversaire ou une date « Time TBA » est une date
 * pure ancrée minuit KST, à ne pas relire dans le fuseau de l'abonné.
 */
type DigestEntry = { label: string; startAt: string; type?: string | null; status?: string | null }

function labelOf({ type, groupName, title, city }: DigestEvent, t: Translate): string {
  if (type === 'anniversary') return birthdayLabel(title, groupName)
  if (!groupName) return title
  if (type === 'concert' && city) {
    return t('{artist} in concert, {city}', { artist: groupName, city })
  }
  return `${groupName} — ${title}`
}

function digestEntries(events: readonly DigestEvent[], t: Translate): DigestEntry[] {
  const entries: DigestEntry[] = []
  const episodes = new Map<string, { title: string; names: string[]; index: number }>()
  for (const e of events) {
    if (e.type === 'music_show') {
      const key = `${e.title}|${e.startAt}`
      const ep = episodes.get(key)
      if (ep) {
        ep.names.push(e.groupName ?? '?')
        continue
      }
      episodes.set(key, { title: e.title, names: [e.groupName ?? '?'], index: entries.length })
      entries.push({ label: '', startAt: e.startAt, type: e.type, status: e.status }) // rempli après
      continue
    }
    entries.push({
      label: labelOf(e, t),
      startAt: e.startAt,
      type: e.type,
      status: e.status,
    })
  }
  for (const ep of episodes.values()) {
    entries[ep.index].label =
      ep.names.length === 1
        ? `${ep.names[0]} — ${ep.title}`
        : ep.names.length === 2
          ? `${ep.title} (${ep.names[0]}, ${ep.names[1]})`
          : t('{title} ({n} artists)', { title: ep.title, n: ep.names.length })
  }
  return entries
}

/**
 * « today » / « tomorrow » / « Sat » — jour de l'event dans le fuseau de
 * l'abonné, SAUF pour les dates pures (anniversaires, « Time TBA ») que
 * eventZone renvoie en KST : elles sont annoncées pour un jour civil, pas pour
 * un instant, et les relire ailleurs les décalait d'un jour à l'ouest de Séoul
 * — un abonné américain lisait « tomorrow » le jour même.
 */
function dayTag(
  e: { startAt: string; type?: string | null; status?: string | null },
  timeZone: string,
  nowIso: string,
  t: Translate,
): string {
  const zone = eventZone({ type: e.type, status: e.status, start_at: e.startAt }, timeZone)
  const eventKey = localDayKey(e.startAt, zone)
  const todayKey = localDayKey(nowIso, zone)
  if (eventKey === todayKey) return t('today')
  // Comparaison de clés YYYY-MM-DD en jours (pas d'heure → pas de DST).
  const diff = Math.round((Date.parse(eventKey) - Date.parse(todayKey)) / 86_400_000)
  if (diff === 1) return t('tomorrow')
  return dateFormat(INTL_LOCALES[t.locale], {
    weekday: 'short',
    timeZone: zone,
  }).format(new Date(e.startAt))
}

/**
 * Wording event-led (retour Rudy 2026-07-17) : l'OS affiche déjà « from
 * KStage », nos titres ne re-citent ni la marque ni « in k-pop ». Le titre
 * porte l'event LE PLUS PROCHE avec son jour ; le body liste la suite avec
 * l'étiquette de jour de chaque entrée (« Tomorrow: … »). Jours calculés dans
 * le fuseau de l'abonné.
 */
function buildPayload(
  events: readonly DigestEvent[],
  edition: DigestEdition,
  timeZone: string,
  nowIso: string,
  t: Translate,
): DigestPayload {
  const entries = digestEntries(events, t)
  const n = entries.length
  const tagOf = (e: DigestEntry) => dayTag(e, timeZone, nowIso, t)

  // Body : « · » plus lisible que la virgule (retour Rudy 2026-07-12) ;
  // l'étiquette de jour n'est répétée que quand elle change (Capitalisée).
  const bodyOf = (list: readonly DigestEntry[], skipped: number) => {
    let lastTag = ''
    const parts = list.map((e) => {
      const tag = tagOf(e)
      if (tag === lastTag) return e.label
      lastTag = tag
      return t('{day}: {event}', { day: tag[0].toUpperCase() + tag.slice(1), event: e.label })
    })
    const more = skipped > 0 ? ` · ${t('+{n} more', { n: skipped })}` : ''
    return parts.join(' · ') + more
  }

  // Action explicite (web.dev push : 1-2 actions texte max) — même cible que
  // le clic sur le corps, mais le bouton rend la notif actionnable d'un geste.
  const actions = [{ action: 'open', title: t('Open calendar') }]

  if (edition === 'weekly') {
    return {
      title: t.count(n, 'Your k-pop week: {n} event', 'Your k-pop week: {n} events'),
      body: bodyOf(entries.slice(0, MAX_LISTED), n - Math.min(n, MAX_LISTED)),
      url: withPushSrc('/calendar'),
      // Le digest du jour REMPLACE celui d'hier au lieu de s'empiler — sans
      // renotify : le remplacement est silencieux (le buzz est réservé aux
      // alertes comeback, audit notifs 2026-08-20).
      tag: 'digest',
      actions,
    }
  }

  // Daily : entrée la plus proche en titre, la suite dans le body.
  const [first, ...rest] = entries
  const title = `${first.label} · ${tagOf(first)}`
  const listed = rest.slice(0, MAX_LISTED)
  return {
    title,
    body: bodyOf(listed, rest.length - listed.length),
    url: withPushSrc('/calendar'),
    tag: 'digest',
    actions,
  }
}

export function buildDigest(
  subscriptions: readonly DigestSubscription[],
  follows: readonly DigestFollow[],
  events: readonly DigestEvent[],
  edition: DigestEdition = 'daily',
  // Types désactivés par user (user_notification_settings enabled=false).
  // Optionnel : sans la map, comportement historique (tout passe).
  disabledTypes?: ReadonlyMap<string, ReadonlySet<string>>,
  // Fuseau IANA par user (profiles.timezone, validé côté route) — sert les
  // étiquettes de jour du payload. Défaut KST (référence k-pop).
  timeZones?: ReadonlyMap<string, string>,
  // Instant du run, injectable pour des tests déterministes.
  nowIso: string = new Date().toISOString(),
  // Langue par user (profiles.locale). Sans réglage : anglais.
  locales?: ReadonlyMap<string, string>,
): DigestMessage[] {
  const groupsByUser = new Map<string, Set<string>>()
  for (const f of follows) {
    const set = groupsByUser.get(f.userId) ?? new Set<string>()
    set.add(f.groupId)
    groupsByUser.set(f.userId, set)
  }

  const sorted = [...events].sort((a, b) => a.startAt.localeCompare(b.startAt))

  const now = new Date(nowIso)
  const messages: DigestMessage[] = []
  for (const subscription of subscriptions) {
    const followed = groupsByUser.get(subscription.userId)
    if (!followed || followed.size === 0) continue
    const disabled = disabledTypes?.get(subscription.userId)
    const timeZone = timeZones?.get(subscription.userId) ?? 'Asia/Seoul'
    // Filtre AVANT digestLabels : le compte du titre et l'agrégation music_show
    // ne voient que les events pertinents. Event sans type → conservé (compat).
    // Gate de confiance : candidate jamais, monitored seulement
    // confirmed/youtube_api — même règle que le push.
    // Partage des flux (audit notifs 2026-08-20) : un mv/release dont le jour
    // LOCAL de l'abonné est aujourd'hui/demain appartient au flux alertes
    // (⏳/🔥 à 10:45) — le digest l'exclut, sinon le même comeback partait
    // deux fois à 15 min d'écart (jusqu'à 4 push sur 2 jours).
    const home = timeZones?.get(subscription.userId)
    const userEvents = sorted.filter(
      (e) =>
        followed.has(e.groupId) &&
        // Un concert à l'autre bout du monde ne mérite pas une notification ; chez soi, si.
        (e.type !== 'concert' || isInCountryOf(home, e.country)) &&
        passesConfidenceGate(e) &&
        !(e.type && disabled?.has(e.type)) &&
        !coveredByComebackAlert(e, now, timeZone),
    )
    if (userEvents.length === 0) continue
    const t = translatorFor(locales?.get(subscription.userId))
    messages.push({ subscription, payload: buildPayload(userEvents, edition, timeZone, nowIso, t) })
  }
  return messages
}
