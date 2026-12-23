import { displaySongTitle } from '@/lib/events/title'
import { zonedToUtcISO } from '@/lib/events/date'
import { mentionsArtist } from './group-match'
import type { MemberRef } from './mv-version'
import type { UploadItem } from './youtube'

/**
 * Les teasers des chaînes officielles annoncent les sorties, souvent avec la date
 * dans la description (« 2026.11.09 6PM (KST) »). On les lit au passage du scan
 * quotidien : aucune requête de plus.
 *
 * Formats relevés à la main sur 60 vidéos de 30 chaînes le 2026-12-24 : environ
 * six teasers sur dix portent une date.
 */

export interface TeaserGroup {
  slug: string
  name: string
  aliases: readonly string[]
  members: readonly MemberRef[]
}

export interface Teaser {
  groupSlug: string
  videoUrl: string
  imageUrl: string
  publishedAt: string
  /** Nom du titre ou de l'album ; « HYOJUNG – Lost&Found » pour un solo de membre. */
  title: string
  /** Sortie annoncée. `null` : le teaser ne dit pas quand. */
  release: ReleaseMoment | null
}

export interface ReleaseMoment {
  startAt: string
  /** `false` : jour connu, heure absente. */
  hasTime: boolean
}

const TEASER_RE =
  /teaser|trailer|티저|트레일러|highlight medley|하이라이트 메들리|album (?:preview|sampler|spoiler)|\b(?:preview|spoiler)\b|track ?list|concept film|mood sampler|coming soon/i

/** Émissions, objets, concerts : ils ont leurs teasers, souvent datés eux aussi. */
const NOT_A_RELEASE_RE =
  /season'?s greetings|시즌|\bseason\b|project|프로젝트|behind|비하인드|sketch|showcase|쇼케이스|\btour\b|concert|콘서트|fan ?(?:meeting|con|party)|팬미팅|festival|\bevent\b|documentary|다큐|\bmovie\b|drama|드라마|\bep\.?\s*\d|episode|reality|variety|예능|photo ?book|exhibition|pop-?up|vlog|challenge|\bcover\b|practice|reaction|\blive\b/i

const VIDEO_WORDS = '(?:official|m\\/?v|music video|album|special (?:clip|video)|comeback|debut)'
/** « … Official MV Teaser 2 | Film ver. » : tout ce qui suit le nom. */
const TEASER_TAIL_RE = new RegExp(
  `\\s*[(\\[]?\\s*(?:${VIDEO_WORDS}\\s+)*(?:teaser|trailer|티저|트레일러|highlight medley|하이라이트 메들리|preview|sampler|spoiler|track ?list|concept (?:film|trailer)|mood sampler|coming soon)\\b.*$`,
  'i',
)
const TITLE_MAX = 60

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Ce que le teaser annonce, ou `null` si le titre ne le nomme pas. */
export function teasedTitle(rawTitle: string, group: TeaserGroup): string | null {
  const title = rawTitle.normalize('NFKC')
  // « XLOV [i=!] TRAILER » : l'album. En tête, les crochets nomment l'artiste.
  const bracket = /(?<=\S\s*)[[【]([^\]】]+)[\]】]/.exec(title)
  const quoted = /[‘’“”'"「『]/.test(title) ? displaySongTitle(title, group.name) : ''
  let name = quoted && !TEASER_RE.test(quoted) ? quoted : (bracket?.[1] ?? '')
  if (!name) {
    let rest = title.replace(TEASER_TAIL_RE, '')
    for (const artist of [group.name, ...group.aliases]) {
      rest = rest.replace(
        new RegExp(
          `^\\s*${escapeRe(artist)}(?![\\p{L}\\p{N}])\\s*(?:\\([^)]*\\))?\\s*[-–—:|]?\\s*`,
          'iu',
        ),
        '',
      )
    }
    name = displaySongTitle(rest, group.name)
  }
  name = name.trim()
  // Une barre verticale : un titre d'émission, pas un nom de chanson.
  if (
    !name ||
    name.length > TITLE_MAX ||
    name.includes('|') ||
    mentionsArtist(name, group.name, group.aliases)
  ) {
    return null
  }
  const lead = title.trim().toLowerCase()
  const member = group.members.find(
    (m) => m.stage_name.length >= 3 && lead.startsWith(m.stage_name.toLowerCase()),
  )
  return member ? `${member.stage_name} – ${name}` : name
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH_NAME = `(${MONTHS.join('|')})[a-z]*\\.?`
const DAY = '(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?'

type Day = { year: number | null; month: number; day: number }

const DATE_FORMATS: { re: RegExp; read: (m: RegExpExecArray) => Day }[] = [
  // 2026.11.09 · 2026. 11. 09 · 2026-11-09
  {
    re: /(20\d{2})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})(?!\d)/,
    read: (m) => ({ year: +m[1], month: +m[2], day: +m[3] }),
  },
  // 10.23.2026 (labels américains)
  {
    re: /(?<!\d)(\d{1,2})[./](\d{1,2})[./](20\d{2})/,
    read: (m) => ({ year: +m[3], month: +m[1], day: +m[2] }),
  },
  // 2027년 1월 18일 · 1월 18일
  {
    re: /(?:(20\d{2})년\s*)?(\d{1,2})월\s*(\d{1,2})일/,
    read: (m) => ({ year: m[1] ? +m[1] : null, month: +m[2], day: +m[3] }),
  },
  // January 18, 2027 · Jan. 18
  {
    re: new RegExp(`\\b${MONTH_NAME}\\s+${DAY}(?:,?\\s*(20\\d{2}))?`, 'i'),
    read: (m) => ({ year: m[3] ? +m[3] : null, month: monthIndex(m[1]), day: +m[2] }),
  },
  // 18 January 2027
  {
    re: new RegExp(`\\b${DAY}\\s+${MONTH_NAME}(?:,?\\s*(20\\d{2}))?`, 'i'),
    read: (m) => ({ year: m[3] ? +m[3] : null, month: monthIndex(m[2]), day: +m[1] }),
  },
  // « OUT 11/20 », « drops 11/25 » : sans année, il faut un mot de sortie devant.
  {
    re: /\b(?:out|releases?|released|drops?|발매|공개)\D{0,12}(\d{1,2})[./](\d{1,2})(?![./]?\d)/i,
    read: (m) => ({ year: null, month: +m[1], day: +m[2] }),
  },
]
const monthIndex = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1

/** Une date de précommande, d'antenne ou de concert n'est pas une date de sortie. */
const OTHER_DATE_RE =
  /pre-?order|예약|on ?air|온에어|방송|\btour\b|concert|콘서트|ticket|티켓|fan ?meeting|showcase|쇼케이스|pop-?up|\bep\.?\s*\d|clip|클립|store|event|이벤트|응모/i

const TIME_RE =
  /^\s*[(,]?\s*(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*|[월화수목금토일])?\s*[).,|]*\s*(?:at\s+)?(오전|오후)?\s*(\d{1,2})(?::(\d{2}))?\s*(시)?\s*(a\.?m\.?|p\.?m\.?)?\s*\(?\s*(kst|jst|et|est|edt|pt|pst|pdt|utc|gmt)?/i

const ZONES: Record<string, string> = {
  et: 'America/New_York',
  est: 'America/New_York',
  edt: 'America/New_York',
  pt: 'America/Los_Angeles',
  pst: 'America/Los_Angeles',
  pdt: 'America/Los_Angeles',
  utc: 'UTC',
  gmt: 'UTC',
}
const SEOUL = 'Asia/Seoul'
/** Au-delà, la date parle d'autre chose (tournée, saison suivante). */
const MAX_DAYS_AHEAD = 90
const DAY_MS = 86_400_000

/** Heure écrite juste après la date, ramenée à 0-23 h, ou `null`. */
function readTime(after: string): { hour: number; minute: number; zone: string } | null {
  const m = TIME_RE.exec(after)
  if (!m) return null
  const [, koHalf, h, min, siKo, half, zone] = m
  // « 2026.11.20 12 tracks » : un nombre nu n'est pas une heure.
  if (!min && !half && !siKo) return null
  const pm = koHalf === '오후' || /^p/i.test(half ?? '')
  const am = koHalf === '오전' || /^a/i.test(half ?? '')
  let hour = +h
  if (pm && hour < 12) hour += 12
  if (am && hour === 12) hour = 0
  if (hour > 23) return null
  return { hour, minute: min ? +min : 0, zone: ZONES[zone?.toLowerCase() ?? ''] ?? SEOUL }
}

/** La première date de sortie plausible du texte, dans l'ordre où elle est écrite. */
export function announcedRelease(text: string, publishedAt: string): ReleaseMoment | null {
  const published = Date.parse(publishedAt)
  if (!Number.isFinite(published)) return null

  for (const line of text.normalize('NFKC').split('\n')) {
    if (OTHER_DATE_RE.test(line)) continue
    for (const { re, read } of DATE_FORMATS) {
      const m = re.exec(line)
      if (!m) continue
      const { year, month, day } = read(m)
      if (month < 1 || month > 12 || day < 1 || day > 31) continue

      const time = readTime(line.slice(m.index + m[0].length))
      const at = (y: number) =>
        zonedToUtcISO(y, month, day, time?.hour ?? 0, time?.minute ?? 0, time?.zone ?? SEOUL)
      const publishedYear = new Date(published).getUTCFullYear()
      // Sans année : celle du teaser, ou la suivante (teaser de décembre, sortie en janvier).
      const years = year ? [year] : [publishedYear, publishedYear + 1]
      for (const y of years) {
        const startAt = at(y)
        const ahead = Date.parse(startAt) - published
        // Sans heure, la sortie du jour même est datée minuit : une journée de marge.
        if (ahead >= (time ? 0 : -DAY_MS) && ahead <= MAX_DAYS_AHEAD * DAY_MS) {
          return { startAt, hasTime: time !== null }
        }
      }
    }
  }
  return null
}

/** Une vidéo de la chaîne est-elle un teaser de sortie de ce groupe ? */
export function parseTeaser(item: UploadItem, group: TeaserGroup): Teaser | null {
  if (!TEASER_RE.test(item.title) || NOT_A_RELEASE_RE.test(item.title)) return null
  // Mots entiers : « LIVE » ne doit pas désigner IVE, on écrit en base.
  if (!mentionsArtist(item.title, group.name, group.aliases)) return null
  const title = teasedTitle(item.title, group)
  if (!title) return null
  return {
    groupSlug: group.slug,
    videoUrl: `https://www.youtube.com/watch?v=${item.videoId}`,
    imageUrl: `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`,
    publishedAt: item.publishedAt,
    title,
    release: announcedRelease(`${item.title}\n${item.description}`, item.publishedAt),
  }
}
