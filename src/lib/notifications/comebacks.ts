// Construction des push datés par comeback — logique pure et testable
// (aucun I/O). Le cron fournit abonnements + follows + comebacks (events mv/release)
// + l'ensemble des triggers déjà envoyés ; on produit un message par (abonnement,
// event, kind) pertinent et non encore envoyé.
//
// Un comeback déclenche jusqu'à 2 push au fil du temps :
//   day_before, l'annonce : il sort aujourd'hui ou demain, au JOUR LOCAL de
//   l'abonné (`timeZones` userId→IANA, KST sans réglage) ;
//   day_of, « C'est sorti » : seulement une fois l'heure passée. Le robot passe à
//   20 h 50 à Séoul, soit au petit matin à Los Angeles : à ce « jour J », un clip
//   de 13 h à Séoul y était annoncé sorti seize heures trop tôt.
// Le kind `announced` (event ajouté en DB < 24 h) a été COUPÉ (trop de
// notifications) : l'annonce vit dans le digest quotidien, le push est réservé
// aux échéances.
//
// Politique `tentative` : un jour connu sans heure (stocké minuit KST) est un
// jour civil, à lire à Séoul partout. Aucun kind n'annonce d'heure dans son
// copy ; tout FUTUR kind à heure précise (« dans 15 min ») devra l'exclure.

import { eventDayKey, localDayKey } from '@/lib/events/date'
import { withPushSrc } from './push-url'
import type { Translate } from '@/lib/i18n/translate'
import { translatorFor } from '@/lib/i18n/dictionaries'

const DEFAULT_TIME_ZONE = 'Asia/Seoul'

export type ComebackSubscription = {
  userId: string
  endpoint: string
  p256dh: string
  auth: string
}

export type ComebackFollow = { userId: string; groupId: string }

export type ComebackEvent = {
  id: string
  groupId: string
  groupName: string | null
  title: string // déjà nettoyé (displayEventTitle) côté route
  type: string // mv | release — sert au filtre préférences par user
  startAt: string
  status: string // confirmed | tentative (cancelled filtré côté route)
  url: string // déjà résolu (eventHref) côté route
  // Tier de confiance du groupe + type de la
  // source de l'event. Optionnels : absents = comportement historique.
  confidence?: 'verified' | 'monitored' | 'candidate' | null
  sourceType?: string | null
  // Visuels du groupe (audit notifs 2026-08-20) : photo carrée self-hostée →
  // icône de la notif ; paysage/bannière → grande image Android/desktop.
  // Optionnels : absents = icône app générique.
  iconUrl?: string | null
  imageUrl?: string | null
}

/**
 * Gate de confiance — partagé comebacks/digest :
 *   candidate : JAMAIS notifié (identité encore ambiguë) ;
 *   monitored : seulement les données à forte confiance (status confirmed
 *               OU source youtube_api — un MV posté sur la chaîne est un fait) ;
 *   verified / champ absent : comportement historique.
 */
export function passesConfidenceGate(event: {
  confidence?: 'verified' | 'monitored' | 'candidate' | null
  status?: string | null
  sourceType?: string | null
}): boolean {
  if (event.confidence === 'candidate') return false
  if (event.confidence === 'monitored') {
    return event.status === 'confirmed' || event.sourceType === 'youtube_api'
  }
  return true
}

type NotificationKind = 'day_before' | 'day_of'

type ComebackPayload = {
  title: string
  body: string
  url: string
  tag?: string
  icon?: string
  image?: string
  renotify?: boolean
  timestamp?: number
}
type ComebackRecord = { userId: string; eventId: string; kind: NotificationKind }
export type ComebackMessage = {
  subscription: ComebackSubscription
  payload: ComebackPayload
  record: ComebackRecord
}

/**
 * Jusqu'où remonter pour « C'est sorti ». Un passage par jour, à une heure près : en
 * 24 h juste, ce qui sortait entre les deux horaires n'était jamais annoncé.
 */
export const JUST_OUT_MS = 26 * 3_600_000

type DatedComeback = { type?: string | null; status?: string | null; startAt: string }
type Moment = 'out' | 'today' | 'tomorrow'

/** Où en est la sortie chez l'abonné, ou null si on n'en dit rien ce jour-là. */
function momentOf(event: DatedComeback, now: Date, timeZone: string): Moment | null {
  const sinceOut = now.getTime() - Date.parse(event.startAt)
  if (sinceOut >= 0) return sinceOut < JUST_OUT_MS ? 'out' : null
  const { type, status, startAt: start_at } = event
  const day = eventDayKey({ type, status, start_at }, timeZone)
  const today = localDayKey(now.toISOString(), timeZone)
  const days = (Date.parse(day) - Date.parse(today)) / 86_400_000
  return days <= 0 ? 'today' : days === 1 ? 'tomorrow' : null
}

/**
 * Un event mv/release dont le jour local de l'abonné est aujourd'hui ou demain
 * est LA propriété du flux alertes (⏳/🔥) — le digest doit l'exclure, sinon le
 * même comeback part deux fois à 15 min d'écart (10:30 digest, 10:45 alerte —
 * doublon structurel prouvé, audit notifs 2026-08-20). Source unique de la
 * fenêtre : momentOf.
 */
export function coveredByComebackAlert(event: DatedComeback, now: Date, timeZone: string): boolean {
  if (event.type !== 'mv' && event.type !== 'release') return false
  return momentOf(event, now, timeZone) !== null
}

function wording(label: string, moment: Moment, t: Translate) {
  switch (moment) {
    case 'out':
      return { title: t('🔥 Out now: {label}', { label }), body: t('Just dropped — go watch') }
    case 'today':
      return { title: t('⏳ Today: {label}', { label }), body: t('Dropping today') }
    case 'tomorrow':
      return { title: t('⏳ Tomorrow: {label}', { label }), body: t('Dropping tomorrow') }
  }
}

function buildPayload(event: ComebackEvent, moment: Moment, t: Translate): ComebackPayload {
  const label = event.groupName ? `${event.groupName} — ${event.title}` : event.title
  const { title, body } = wording(label, moment, t)
  return {
    title,
    body,
    url: withPushSrc(event.url),
    // tag par event : les rappels successifs du même comeback (annonce → sortie)
    // se REMPLACENT dans le tiroir au lieu de s'empiler ; renotify garde le
    // buzz sur CE remplacement (J-1 → « Out now » le mérite — le digest, lui,
    // se remplace en silence).
    tag: `comeback-${event.id}`,
    renotify: true,
    // Visuels par artiste (MDN showNotification icon/image ; web.dev : icône
    // ≥192 px, grande image large) — fallback icône app dans le SW si absents.
    ...(event.iconUrl ? { icon: event.iconUrl } : {}),
    ...(event.imageUrl ? { image: event.imageUrl } : {}),
    // Horodatage = l'EVENT (tiroir Android trié par timestamp), pas l'envoi.
    timestamp: Date.parse(event.startAt),
  }
}

type Due = { event: ComebackEvent; moment: Moment }

/**
 * Un comeback, un message. L'album et son clip sortent le même jour : le clip suffit, c'est lui
 * qu'on va voir. Et une chanson à plusieurs est rangée chez chacun de ceux que l'abonné suit.
 */
function oncePerRelease(due: readonly Due[]): Due[] {
  const dayOf = (event: ComebackEvent) => localDayKey(event.startAt, DEFAULT_TIME_ZONE)
  const clipKey = (event: ComebackEvent) => `${event.groupId} ${dayOf(event)}`
  const clips = new Set(due.flatMap(({ event }) => (event.type === 'mv' ? clipKey(event) : [])))
  const said = new Set<string>()
  return due.filter(({ event }) => {
    if (event.type === 'release' && clips.has(clipKey(event))) return false
    const song = `${event.type} ${dayOf(event)} ${event.title.toLowerCase()}`
    if (said.has(song)) return false
    said.add(song)
    return true
  })
}

export function buildComebackNotifications(
  subscriptions: readonly ComebackSubscription[],
  follows: readonly ComebackFollow[],
  events: readonly ComebackEvent[],
  alreadySent: ReadonlySet<string>, // clés `userId:eventId:kind`
  now: Date,
  // Types désactivés par user (user_notification_settings enabled=false).
  // Optionnel : sans la map, comportement historique (tout passe).
  disabledTypes?: ReadonlyMap<string, ReadonlySet<string>>,
  // Fuseau IANA par user (profiles.timezone, déjà validé côté route).
  // Optionnel : sans la map, comportement historique (KST pour tous). La dédup
  // userId:eventId:kind garantit toujours ≤ 2 push par event par user.
  timeZones?: ReadonlyMap<string, string>,
  // Langue par user (profiles.locale). Sans réglage : anglais.
  locales?: ReadonlyMap<string, string>,
): ComebackMessage[] {
  // user → groupes suivis
  const groupsByUser = new Map<string, Set<string>>()
  for (const f of follows) {
    const set = groupsByUser.get(f.userId) ?? new Set<string>()
    set.add(f.groupId)
    groupsByUser.set(f.userId, set)
  }

  const messages: ComebackMessage[] = []
  for (const subscription of subscriptions) {
    const followed = groupsByUser.get(subscription.userId)
    if (!followed || followed.size === 0) continue
    const disabled = disabledTypes?.get(subscription.userId)
    const timeZone = timeZones?.get(subscription.userId) ?? DEFAULT_TIME_ZONE
    const due = events.flatMap((event): Due[] => {
      if (!followed.has(event.groupId) || !passesConfidenceGate(event)) return []
      if (disabled?.has(event.type)) return []
      const moment = momentOf(event, now, timeZone)
      return moment ? [{ event, moment }] : []
    })
    for (const { event, moment } of oncePerRelease(due)) {
      const kind = moment === 'out' ? 'day_of' : 'day_before'
      const key = `${subscription.userId}:${event.id}:${kind}`
      if (alreadySent.has(key)) continue
      messages.push({
        subscription,
        payload: buildPayload(event, moment, translatorFor(locales?.get(subscription.userId))),
        record: { userId: subscription.userId, eventId: event.id, kind },
      })
    }
  }
  return messages
}
