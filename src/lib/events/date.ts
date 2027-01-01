// Helpers de date purs et testables. KST = UTC+9, sans DST.
import { INTL_LOCALES, type Locale } from '@/lib/i18n/config'
import { dateFormat } from '@/lib/i18n/formats'
import type { Translate } from '@/lib/i18n/translate'

const KST_OFFSET_MS = 9 * 60 * 60 * 1000

/** Décalage réel d'un fuseau IANA à un instant donné, DST compris, en ms. */
function zoneOffsetMs(utcMs: number, timeZone: string): number {
  const parts = dateFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(utcMs))
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0')
  const wallAsUtc = Date.UTC(
    n('year'),
    n('month') - 1,
    n('day'),
    n('hour'),
    n('minute'),
    n('second'),
  )
  return wallAsUtc - utcMs
}

/**
 * Bornes d'un mois exprimées dans le fuseau du VIEWER, en UTC ISO.
 *
 * Le calendrier interrogeait un mois KST puis rangeait les résultats dans les
 * jours civils du viewer : un event du 1er du mois à 00:00 KST tombe la veille
 * partout à l'ouest de Séoul, donc hors de la fenêtre du mois précédent ET
 * sans cellule dans le mois suivant — il disparaissait des deux pages
 * (mesuré le 2026-08-23 : la grille d'août montrait 5 events au 1er en
 * America/Los_Angeles contre 7 en Asia/Seoul, les 2 manquants nulle part).
 *
 * Le décalage est relu APRÈS la première estimation : sans ce second passage,
 * un mois qui commence du mauvais côté d'un changement d'heure est décalé
 * d'une heure.
 * @param month 1-12
 */
export function getMonthRangeInZone(year: number, month: number, timeZone: string) {
  return {
    startISO: zonedToUtcISO(year, month, 1, 0, 0, timeZone),
    endISO: zonedToUtcISO(year, month + 1, 1, 0, 0, timeZone),
  }
}

/** Une horloge murale (« 18 janvier, 13:00 à New York ») en UTC ISO. `month` : 1-12. */
export function zonedToUtcISO(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): string {
  const wall = Date.UTC(year, month - 1, day, hour, minute)
  // Relu après la première estimation : autour d'un changement d'heure, le
  // décalage de l'horloge murale n'est pas celui de l'instant réel.
  const utc = wall - zoneOffsetMs(wall, timeZone)
  return new Date(wall - zoneOffsetMs(utc, timeZone)).toISOString()
}

/** L'instant date-t-il de plus de `days` jours ? */
export function isOlderThanDays(iso: string, days: number, nowMs = Date.now()): boolean {
  return nowMs - Date.parse(iso) > days * 86_400_000
}

/** Date ISO strictement future ? (nowMs injectable — purity lint des RSC.) */
export function isFutureDate(iso: string | null | undefined, nowMs = Date.now()): boolean {
  return !!iso && Date.parse(iso) > nowMs
}

/**
 * Convertit une horloge KST (heure de Séoul, UTC+9 sans DST) en UTC ISO.
 * @param monthIndex 0-11
 */
export function kstToUtcISO(
  year: number,
  monthIndex: number,
  day: number,
  hour = 0,
  minute = 0,
): string {
  return new Date(Date.UTC(year, monthIndex, day, hour, minute) - KST_OFFSET_MS).toISOString()
}

/**
 * Un event `tentative` stocké à MINUIT KST (heure technique par défaut de
 * kstToUtcISO) = jour connu, heure inconnue. Une sortie est alors un JOUR, comme
 * un anniversaire : on n'écrit ni « 00:00 », ni « heure à venir ». Le test minuit
 * exclut les slots music-show (tentative mais à l'heure réelle du show).
 */
export const isTimeTBA = (e: { status?: string | null; start_at?: string | null }): boolean =>
  e.status === 'tentative' && !!e.start_at && kstTime24h(e.start_at) === '00:00'

/**
 * Clé de jour 'YYYY-MM-DD' d'un instant, lue dans un fuseau IANA donné.
 * Via Intl (résout DST + offsets), contrairement à un offset fixe.
 */
export function localDayKey(iso: string, timeZone: string): string {
  const parts = dateFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(iso))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/** Clé de jour 'YYYY-MM-DD' du moment, lue en heure de Séoul. */
export function kstDayKey(iso: string): string {
  return localDayKey(iso, 'Asia/Seoul')
}

/**
 * Bornes UTC [from, to) du jour KST contenant l'instant donné. Sert les
 * requêtes « même épisode ce jour-là » du scraper music shows (l'idempotence
 * par jour KST — le carrd révise parfois l'heure d'un épisode).
 */
export function kstDayBounds(iso: string): { from: string; to: string } {
  const day = kstDayKey(iso) // YYYY-MM-DD en KST
  const fromMs = Date.parse(`${day}T00:00:00+09:00`)
  return {
    from: new Date(fromMs).toISOString(),
    to: new Date(fromMs + 24 * 60 * 60 * 1000).toISOString(),
  }
}

/**
 * Clé de jour d'un EVENT, consciente de sa sémantique :
 * - `anniversary` = DATE PURE (l'anniversaire de Wonwoo est le 17 juillet dans
 *   tous les fuseaux). Les générateurs l'ancrent à minuit KST → la lire en KST
 *   retrouve la date civile ; la lire dans le fuseau du viewer la ferait
 *   glisser à J-1 partout à l'ouest de Séoul (bug du 2026-07-17).
 * - `tentative` à 00:00 KST (sortie sans heure) = DATE PURE elle aussi : le jour est
 *   annoncé, l'heure ne l'est pas, et l'ancrage à minuit KST est une
 *   convention de stockage, pas un horaire. La lire dans le fuseau du viewer
 *   la faisait glisser à J-1 à l'ouest de Séoul — même bug que les
 *   anniversaires, resté ouvert pour cette famille (47 events en base).
 * - `concert` = DATE PURE, le jour civil dans la ville du concert.
 * - tout le reste = instant réel → jour local du viewer (cohérent avec l'heure
 *   locale mise en avant et le day_of des push).
 */
export function eventZone(
  event: { type?: string | null; status?: string | null; start_at?: string | null },
  timeZone: string,
): string {
  const pureDate = event.type === 'anniversary' || event.type === 'concert' || isTimeTBA(event)
  return pureDate ? 'Asia/Seoul' : timeZone
}

export function eventDayKey(
  event: { start_at: string; type?: string | null; status?: string | null },
  timeZone: string,
): string {
  return localDayKey(event.start_at, eventZone(event, timeZone))
}

type Dated = {
  start_at: string
  end_at?: string | null
  type?: string | null
  status?: string | null
}

/**
 * Encore à venir ? Sans heure connue, une sortie l'est toute la journée : rangée
 * à minuit à Séoul, elle quittait l'accueil à 00:01, le jour même. Un concert, lui,
 * l'est jusqu'à son dernier soir.
 */
export function isAhead(event: Dated, timeZone: string, nowIso = new Date().toISOString()) {
  if (event.type === 'concert') {
    return kstDayKey(event.end_at ?? event.start_at) >= localDayKey(nowIso, timeZone)
  }
  return isTimeTBA(event)
    ? eventDayKey(event, timeZone) >= localDayKey(nowIso, timeZone)
    : Date.parse(event.start_at) >= Date.parse(nowIso)
}

/** Un album ou un clip déjà disponible : son heure n'apprend plus rien. */
export function isOut(event: Dated, timeZone: string, nowIso = new Date().toISOString()): boolean {
  return (event.type === 'release' || event.type === 'mv') && !isAhead(event, timeZone, nowIso)
}

/** Les jours où il a lieu. Un concert de trois soirs en a trois, tout le reste un seul. */
export function eventDays(event: Dated, timeZone: string): string[] {
  const days = [eventDayKey(event, timeZone)]
  const last = event.type === 'concert' && event.end_at ? kstDayKey(event.end_at) : days[0]
  while (days.at(-1)! < last) days.push(dayAfter(days.at(-1)!))
  return days
}

const dayAfter = (day: string): string =>
  new Date(Date.parse(day) + 86_400_000).toISOString().slice(0, 10)

/** Regroupe des events par jour, dates pures (anniversaires, sorties sans heure) comprises. */
export function groupEventsByEventDay<T extends Dated>(
  events: readonly T[],
  timeZone: string,
): Map<string, T[]> {
  const byDay = new Map<string, T[]>()
  for (const event of events) {
    for (const day of eventDays(event, timeZone)) {
      byDay.set(day, [...(byDay.get(day) ?? []), event])
    }
  }
  return byDay
}

export function formatEventDate(iso: string, timezone: string) {
  return dateFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: timezone,
  }).format(new Date(iso))
}

/**
 * Formate un instant en heure de Séoul (KST), dans la langue du site, avec les champs
 * Intl voulus. Source unique : remplace les helpers `kstFormat` qui étaient
 * copiés à l'identique dans event-card, home/event-card et la page /mv/[slug].
 */
export function formatKst(iso: string, locale: Locale, opts: Intl.DateTimeFormatOptions): string {
  return dateFormat(INTL_LOCALES[locale], { timeZone: 'Asia/Seoul', ...opts }).format(new Date(iso))
}

/**
 * Heure KST en 24 h (« 18:00 ») — la référence k-pop, mise en avant.
 * `hourCycle: 'h23'` (pas `hour12: false`) : selon la version ICU, hour12:false
 * résout en cycle h24 et rend minuit « 24:30 » (Node 20 = la CI rouge du
 * 17/06 → 05/07 ; idem vieux navigateurs). h23 garantit « 00:30 » partout.
 */
export function kstTime24h(iso: string): string {
  return formatKst(iso, 'en', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
}

/** « 10:00 », « 10:00 AM » : l'heure du visiteur, celle de ses réglages s'il en a choisi une. */
export function timeOfDay(iso: string, locale: Locale, timeZone: string): string {
  return (
    dateFormat(INTL_LOCALES[locale], { hour: 'numeric', minute: '2-digit', timeZone })
      .format(new Date(iso))
      // Safari met une espace fine avant « PM », le serveur une vraie : React redessinerait la page.
      .replace(/\u202f/g, ' ')
  )
}

/** À Tokyo, il est la même heure qu'à Séoul. */
export const isKoreanTime = (iso: string, timeZone: string): boolean => {
  const clock = (zone: string) => timeOfDay(iso, 'en', zone) + localDayKey(iso, zone)
  return clock(timeZone) === clock('Asia/Seoul')
}

/**
 * « 4 janv. 2027, 10:00 chez toi (18:00 KST) », et une seule heure quand c'est la même. `date` est
 * celle du visiteur : les deux doivent parler du même jour.
 */
export function dateAndTime(iso: string, date: string, timeZone: string, t: Translate): string {
  const kst = kstTime24h(iso)
  return isKoreanTime(iso, timeZone)
    ? t('{date}, {kst} KST', { date, kst })
    : t('{date}, {time} your time ({kst} KST)', {
        date,
        time: timeOfDay(iso, t.locale, timeZone),
        kst,
      })
}

/**
 * Temps relatif court (« just now », « 5m ago », « 3h ago », « 2d ago »,
 * « 3w ago », « 5mo ago », « 1y ago ») — impl unique pour sidebar, commentaires
 * et fiche MV (3 copies locales consolidées, audit 2026-07-04).
 */
export function relativeTime(iso: string, t: Translate, nowMs = Date.now()): string {
  const min = Math.floor((nowMs - new Date(iso).getTime()) / 60_000)
  if (min < 1) return t('just now')
  if (min < 60) return t('{n}m ago', { n: min })
  const h = Math.floor(min / 60)
  if (h < 24) return t('{n}h ago', { n: h })
  const d = Math.floor(h / 24)
  if (d < 7) return t('{n}d ago', { n: d })
  if (d < 35) return t('{n}w ago', { n: Math.floor(d / 7) })
  if (d < 365) return t('{n}mo ago', { n: Math.floor(d / 30) })
  const y = Math.floor(d / 365)
  return y === 1 ? t('1y ago') : t('{n}y ago', { n: y })
}

/** « Jun 28 » — date courte (listes denses), fuseau paramétrable. */
export function shortDate(iso: string, locale: Locale, timeZone = 'Asia/Seoul'): string {
  return dateFormat(INTL_LOCALES[locale], {
    month: 'short',
    day: 'numeric',
    timeZone,
  }).format(new Date(iso))
}

/** « Thu 6:00 PM » — un rendez-vous de la semaine. */
export function weekdayAndTime(iso: string, locale: Locale, timeZone: string): string {
  return dateFormat(INTL_LOCALES[locale], {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(new Date(iso))
}

/** « Jul 12, 2026 » — date complète courte (passages music-show : le jour
 * compte, et l'année distingue deux épisodes éloignés). */
export function dayMonthYear(iso: string, locale: Locale, timeZone = 'Asia/Seoul'): string {
  return dateFormat(INTL_LOCALES[locale], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone,
  }).format(new Date(iso))
}

/** « Mar 2026 » — mois + année (profil « Fan since » en UTC ; cartes MV / Top
 * Rated en KST — retour de Rudy : mois-année, pas de jour ni d'apostrophe). */
export function monthYear(iso: string, locale: Locale, timeZone = 'UTC'): string {
  return dateFormat(INTL_LOCALES[locale], {
    year: 'numeric',
    month: 'short',
    timeZone,
  }).format(new Date(iso))
}

/**
 * Étiquette D-day (« D-2 », « D-DAY ») d'un event, en jours calendaires dans le
 * fuseau donné (Data Desk : colonne D-day des queues, tags hero/tuiles).
 * Passé → « D+n » (ne devrait pas s'afficher : les queues sont future-only).
 */
export function formatDDay(iso: string, timeZone: string, t: Translate, nowIso?: string): string {
  return ddayFromKeys(
    t,
    localDayKey(iso, timeZone),
    localDayKey(nowIso ?? new Date().toISOString(), timeZone),
  )
}

/**
 * D-day d'un EVENT : date civile pour les anniversaires, jour local sinon (cf. eventDayKey).
 * Un concert de deux soirs est encore « Jour J » le second, pas « J+1 ».
 */
export function eventDDay(event: Dated, timeZone: string, t: Translate, nowIso?: string): string {
  const today = localDayKey(nowIso ?? new Date().toISOString(), timeZone)
  const start = eventDayKey(event, timeZone)
  const isOn = event.type === 'concert' && start < today && isAhead(event, timeZone, nowIso)
  return ddayFromKeys(t, isOn ? today : start, today)
}

/** Aujourd'hui pour le visiteur : même règle que le D-day, sans passer par son texte. */
export function isEventToday(
  event: { start_at: string; type?: string | null; status?: string | null },
  timeZone: string,
): boolean {
  return eventDayKey(event, timeZone) === localDayKey(new Date().toISOString(), timeZone)
}

function ddayFromKeys(t: Translate, eventKey: string, todayKey: string): string {
  // Les clés YYYY-MM-DD se comparent en jours via Date.UTC (pas d'heure → pas de DST).
  const days = Math.round((Date.parse(eventKey) - Date.parse(todayKey)) / 86_400_000)
  if (days === 0) return t('D-DAY')
  return days > 0 ? t('D-{n}', { n: days }) : t('D+{n}', { n: -days })
}

/** « Jan 16–17 », « Jan 31 – Feb 1 », « Feb 27 » ; « 16–17 janv. » ; « 1月16–17日 ». */
export function dayRange(startIso: string, endIso: string | null, locale: Locale): string {
  const short = (iso: string) => formatKst(iso, locale, { month: 'short', day: 'numeric' })
  const part = (iso: string, unit: 'month' | 'day') => formatKst(iso, 'en', { [unit]: 'numeric' })

  const start = short(startIso)
  const end = endIso ? short(endIso) : start
  if (!endIso || start === end) return start
  if (part(startIso, 'month') !== part(endIso, 'month')) return `${start} – ${end}`
  const days = `${part(startIso, 'day')}–${part(endIso, 'day')}`
  // Par morceaux : en japonais, « 1月1日 » contient deux fois le même nombre.
  return dateFormat(INTL_LOCALES[locale], {
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Seoul',
  })
    .formatToParts(new Date(startIso))
    .map(({ type, value }) => (type === 'day' ? days : value))
    .join('')
}
