// Le nom d'une chanson, et rien d'autre : « GIRLZ ONE », « Official MV »,
// « Feat. », « Prod. », le doublon coréen et les émojis restent sur YouTube.
// Règles pures, appliquées après l'extraction de `displaySongTitle`.

const HANGUL = /[가-힣ㄱ-ㅎㅏ-ㅣ]/
const ASIAN = /[가-힣ㄱ-ㅎㅏ-ㅣ\u3040-\u30ff\u4e00-\u9fff]/
const LATIN_WORD = /[A-Za-zÀ-ÿ]{2}/

/** Ce que YouTube ajoute au nom de la chanson. */
const LABEL =
  '(?:(?:the\\s+)?(?:un)?official\\s+(?:[\\w-]+\\s+){0,3}(?:video|mv|m\\/v|clip|film)' +
  '|(?:self(?:ie|-?made|-?filmed|-?cam)?|diy|fan|full|shorts?)\\s*(?:mv|m\\/v)' +
  '|(?:official\\s+)?(?:special\\s+)?(?:music|performance|dance(?:\\s+performance)?|lyric|track|self\\s+made|special|visual|concept|animation|animated|live)\\s+(?:video|clip|film)' +
  '|mv|m\\/v|visuali[sz]er|official(?=\\s*$))'
const LABEL_ALONE = new RegExp(`^[\\s\\[(【《]*${LABEL}[\\s\\])】》!]*$`, 'i')
const LABEL_FIRST = new RegExp(
  `^[\\s\\[(【《]*${LABEL}(?![\\w/])[\\s\\])】》]*[-–—:|_]?\\s*(?=\\S)`,
  'i',
)
/** À partir de l'étiquette, tout ce qui suit parle de la vidéo. */
const LABEL_AND_REST = new RegExp(
  `\\s*[-–—:_]?\\s*[\\[(【]?\\s*(?<![\\w/])${LABEL}(?![\\w/]).*$`,
  'i',
)

const CREDIT =
  /^\s*(?:feat|ft|featuring|prod|with|w\/|duet\s+with|produced\s+by|guitar\s+by|sung\s+by|song\s+by)(?![a-z])/i
/** « … feat. X », « … ft. X », et « (Trip Advisor) with FUSE ». */
const CREDIT_AT_END = /(?:\s+(?:feat|ft|prod)\b\.?|(?<=\))\s+with)\s*\S.*$/i

/** Une déclinaison se garde : elle distingue deux clips de la même chanson. */
const VERSION =
  /\b(?:ver|version|remix|remake|mix|re:?works|edit|inst|instrumental|acoustic|solo)\b|\b(?:part|pt|side|vol)\.?\s*(?:\d|[ab]\b)/i
/** « (KOR/ENG) », « (2015 KOR) », « (SUB) » : la langue des sous-titres. */
const SUBTITLES =
  /^[\s\d/&,+]*(?:(?:kor|eng|jpn?|chn?|cn|kr|en|ind|idn|esp|spa|tha|vie|sub|subs|cc|4k|hd)[\s/&,+\d]*)+$/i

/** « -JP Ver.- », « - JP Ver. », « Smile ver. » : une version, écrite sans parenthèses. */
const BARE_VERSION =
  /(?:\s*[-–—]\s*((?:[^\s-–—]+\s+)?[^\s-–—]+\s+ver(?:sion)?\.?)\s*[-–—]?|\s+([^\s()]+\s+ver(?:sion)?\.?))\s*$/i
/** Un format de vidéo, pas un mot de la chanson. */
const FORMAT_AT_END = /(?<=[)\]])\s*(?:vertical|special|hd|4k)\s*$|\s+vertical\s*$/i

/** Émojis et ornements collés en fin de titre. */
const ORNAMENTS = /[\s\p{Extended_Pictographic}\u200d\ufe0f‧₊˚⁺⊹･ﾟ✧♡♥★☆]+$/u

const tidy = (text: string) =>
  text
    .replace(ORNAMENTS, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s—–\-:·|_,/]+|[\s—–\-:·|_,/]+$/g, '')
    // Tout le titre entre parenthèses, ou une citation jamais refermée.
    .replace(/^\(([^()]*)\)$/, '$1')
    .replace(/^['‘"“](?=[^'’"”]+$)/, '')
    .trim()

/** Le titre découpé en texte et parenthèses, imbriquées comprises : « HANN(Alone) » reste entier. */
function pieces(text: string): { text: string; inner: string | null }[] {
  const out: { text: string; inner: string | null }[] = []
  let from = 0
  for (let i = 0; i < text.length; i++) {
    if (!/[(（\[]/.test(text[i])) continue
    let depth = 1
    let end = i + 1
    for (; end < text.length && depth > 0; end++) {
      if (/[(（\[]/.test(text[end])) depth++
      else if (/[)）\]]/.test(text[end])) depth--
    }
    if (depth > 0) break
    out.push({ text: text.slice(from, i), inner: null })
    out.push({ text: text.slice(i, end), inner: text.slice(i + 1, end - 1).trim() })
    from = end
    i = end - 1
  }
  out.push({ text: text.slice(from), inner: null })
  return out.filter((piece) => piece.text !== '')
}

const dropParens = (text: string, unwanted: (inner: string) => boolean) =>
  pieces(text)
    .filter((piece) => piece.inner === null || !unwanted(piece.inner))
    .map((piece) => piece.text)
    .join('')

/** « A｜B », « A │ B », et le « l » minuscule que GIRLZ ONE emploie comme barre. */
function segments(text: string, groupName?: string | null): string[] {
  let t = text.replace(/[｜│ㅣ¦]/g, '|').replace(/(\b(?:mv|m\/v|video)\s+)[lI](?=\s)/gi, '$1|')
  if (groupName) {
    const name = groupName.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    t = t.replace(new RegExp(`\\s[lI]\\s+(?=${name}(?![A-Za-z0-9]))`, 'i'), ' | ')
  }
  // « GO! GO! I 김부장 (Agent Kim) OST Part.1 » : la chanson, puis la série.
  // « Lovey Dovey :: 내 여자친구는 상남자 OST Part.2 » aussi.
  // Pas « Say I Love You (The Matchmakers OST Part.3) », où la série est entre parenthèses.
  t = t.replace(/\s(?:[lI]|::)\s(?=(?:[^()]|\([^()]*\))*\bOST\b)/, ' | ')
  // « [지리산 OST | MV ] Part.8 태연 - 나의 작은 정원 » : une étiquette, barre comprise.
  t = t.replace(/^\s*\[[^[\]]*\bOST\b[^[\]]*\]\s*(?:Part\.?\s*\d+\s*)?(?=\S)/i, '')
  return t.split('|').map((part) => part.trim())
}

/**
 * Le segment qui porte la chanson : ni une étiquette, ni une liste de
 * sous-titres, ni le nom du groupe suivi d'un numéro (« GIRLZ ONE 7th »).
 */
export function songSegment(text: string, groupName?: string | null): string {
  const parts = segments(text, groupName)
  if (parts.length === 1) return parts[0]
  const name = groupName?.trim().toLowerCase()
  const useful = parts.filter((part) => {
    if (!part || LABEL_ALONE.test(part) || SUBTITLES.test(part)) return false
    const rest = name && part.toLowerCase().startsWith(name) ? part.slice(name.length) : null
    return rest === null || /[-–—'"‘“]/.test(rest)
  })
  // « THE SQUAD | IVE - Renegade » : le segment qui nomme le groupe ET un titre.
  const signed = useful.find((part) => name && part.toLowerCase().startsWith(name))
  // « Special Video | Apink 너의 모든 순간을 사랑해 » : tout sauf l'étiquette.
  const spoken = parts.find((part) => part && !LABEL_ALONE.test(part) && !SUBTITLES.test(part))
  return signed ?? useful[0] ?? spoken ?? parts.find(Boolean) ?? text
}

/** « Selfie ver. », « Japanese Short Ver. » : ce qui distingue ce clip, après l'étiquette. */
const VERSION_IN_REST = /(?:[^\s()[\]]+\s+){1,2}ver(?:sion)?\b\.?/i

/** Retire l'étiquette, où qu'elle soit, sans jamais vider le titre ni perdre la version. */
export function withoutLabel(text: string): string {
  const label = new RegExp(`(?<![\\w/])${LABEL}(?![\\w/])`, 'i')
  const parts = pieces(text)
  const at = parts.findIndex(({ inner }) => inner !== null && LABEL_ALONE.test(inner))
  if (at > 0) {
    const before = parts.slice(0, at)
    if (tidy(before.map((part) => part.text).join('')))
      return withoutLabel(before.map((part) => part.text).join(''))
  }
  // « (Acoustic Ver. M/V) » garde sa version, « (HD Music Video) » disparaît.
  const unpacked = parts
    .map(({ text: raw, inner }) => {
      if (inner === null || !label.test(inner)) return raw
      const version = VERSION_IN_REST.exec(inner.replace(label, ''))?.[0]
      return version ? ` (${tidy(version)})` : ' '
    })
    .join('')
  // « The Purge (Official Video) - Jay Park, pH-1 » : après l'étiquette, les crédits.
  const start = tidy(unpacked) ? unpacked : text
  // « SPECIAL CLIP [D-DAY] », « [꽃이 되어줄게] - Special Clip » : la chanson est entre crochets.
  const boxed = parts.length === 2 && parts.find(({ text: raw }) => raw.startsWith('['))
  if (boxed && parts.some(({ text: raw, inner }) => inner === null && LABEL_ALONE.test(tidy(raw))))
    return boxed.inner ?? text
  const head = start.replace(LABEL_FIRST, '')
  const body = tidy(head) ? head : start
  const cut = body.replace(LABEL_AND_REST, '')
  if (!tidy(cut)) return body
  const rest = body.slice(cut.length).replace(label, '')
  const version = VERSION.test(cut) ? undefined : VERSION_IN_REST.exec(rest)?.[0]
  return version ? `${cut.trim()} (${version.trim()})` : cut
}

/**
 * Deux langues pour un même nom : on garde celle qui se lit partout.
 * « Juliette (줄리엣) » → « Juliette » ; « 붐붐(BOOMBOOM) » → « BOOMBOOM ».
 */
function oneLanguage(text: string): string {
  const parens = pieces(text).flatMap((piece) => piece.inner ?? [])
  const outside = dropParens(text, () => true)
  const translation = translationIn(parens)
  // « Dr. 베베(Dr. BeBe) » : la glose reprend le latin déjà là, elle est le titre entier.
  const latin = outside.match(/[A-Za-z]{2,}/g) ?? []
  const whole = translation && latin.every((word) => translation.name.includes(word))
  if (!ASIAN.test(outside) || (latin.length > 0 && !whole))
    return latin.length > 0 ? dropParens(text, (inner) => ASIAN.test(inner)) : text
  if (!translation) return text
  const version = parens.find((inner) => inner !== translation.from && VERSION.test(inner))
  return version ? `${translation.name} (${version})` : translation.name
}

/** La parenthèse qui traduit le titre : ni version, ni série, ni suite « (mwah…) ». */
function translationIn(parens: readonly string[]): { name: string; from: string } | null {
  for (const from of parens) {
    if (VERSION.test(from) || SUBTITLES.test(from) || /\bost\b|^narr\.|…$/i.test(from)) continue
    const parts = from.split(ASIAN.test(from) ? /[;/:]|\s-\s/ : /;/)
    const name = parts.find((part) => LATIN_WORD.test(part) && !ASIAN.test(part))?.trim()
    if (name) return { name, from }
  }
  return null
}

/**
 * « 유월의 날씨 Weather In June » : deux blocs, un par langue, chacun complet.
 * Seulement hors guillemets : « '오늘만 I LOVE YOU' » EST le nom de la chanson.
 */
function withoutTranslation(text: string): string {
  const body = dropParens(text, () => true).trim()
  if (!text.trim().startsWith(body) || /\bost\b/i.test(body)) return text
  const words = body.split(/\s+/)
  const asian = words.map((word) => ASIAN.test(word))
  const changes = asian.filter((is, i) => i > 0 && is !== asian[i - 1]).length
  const latin = words.filter((_, i) => !asian[i]).join(' ')
  // « LOVE 하자 », « 내 이름 X » : un mot court n'est pas une traduction.
  const isTitle = /^[\dA-Z(“"'‘]/.test(latin) && latin.replace(/[^A-Za-z]/g, '').length >= 5
  return changes === 1 && isTitle && HANGUL.test(body) ? text.replace(body, latin) : text
}

/** « 유재필 (YJP) - 우리 흥 (We Heung) » : à gauche du tiret, l'artiste. */
function afterArtist(text: string, group: string | null): string {
  const cut = /^(.+?)(?:\s+[-–—─_]\s+|\s*－\s*|(?<=\))\s*_\s*|(?<=[)\]])-\s+)(\S.*)$/.exec(text)
  // « Every End of the Day(스무 살의 봄 - 하루 끝) » : ce tiret est dans la parenthèse.
  if (cut && /[([][^)\]]*$/.test(cut[1])) return text
  // « 목소리 - 비투비(BTOB) », « CARRY YOU - BamBam x MINNIE » : la chanson d'abord, puis l'artiste.
  const right = cut?.[2].replace(CREDIT_AT_END, '') ?? ''
  const signers = [
    ...dropParens(right, () => true).split(/\s+[x×&]\s+/i),
    /\S\(([^()]+)\)\s*$/.exec(right)?.[1] ?? '',
  ].map(compactName)
  if (cut && group && signers.includes(group)) return cut[1]
  // « DNA Remix - 박재범, pH-1, Choo » : une liste d'invités, la chanson est à gauche.
  const names = cut ? dropParens(cut[2], () => true).replace(CREDIT_AT_END, '') : ''
  if (cut && names.split(',').length > 3) return cut[1]
  // « Song - (Acoustic Ver.) », mais pas « 미연 - 기도 (Ver.Acoustic) », ni la série d'un OST.
  const isVersion = VERSION.test(names) || (!names.trim() && VERSION.test(cut?.[2] ?? ''))
  return cut && LATIN_OR_ASIAN.test(cut[2]) && !isVersion ? cut[2] : text
}
const LATIN_OR_ASIAN = /[A-Za-z]{2}|[가-힣\u3040-\u30ff\u4e00-\u9fff]/

/**
 * Le nom de la chanson, une fois le groupe et l'étiquette retirés.
 * `quoted` : YouTube le citait entre guillemets, on ne touche pas à ses mots.
 */
export function tidySongName(
  name: string,
  { quoted, groupName }: { quoted: boolean; groupName?: string | null },
): string {
  const group = groupName ? compactName(groupName) : null
  const isGroup = (inner: string) => !!group && compactName(inner) === group
  const isNoise = (inner: string) => CREDIT.test(inner) || SUBTITLES.test(inner) || isGroup(inner)
  let t = name.replace(/\s#(?!\d)\S+/g, '')
  // « 두 글자 [스타트업 OST Part.11 (START-UP OST Part.11)] » : la série.
  t = t.replace(/(?<=\S)\s*\[[^[\]]*\b(?:OST|Pt\.?\s*\d)[^[\]]*\]/gi, '')
  t = t.replace(/(?<=\S)\s*\([^()]*\bOST\b[^()]*\)/gi, '')
  if (!quoted) t = afterArtist(t, group)
  t = dropParens(t, isNoise)
  // « [우리 흥 (We Heung) Feat. 주호] » : la chanson est dans les crochets.
  // « 에이핑크 [고마워 (Thank you)] » aussi, derrière le nom coréen du groupe.
  const parts = pieces(t.trim())
  const last = parts.at(-1)
  const before = parts.length === 2 ? parts[0].text : ''
  const bracketed = !quoted && last?.text.startsWith('[') && !LATIN_WORD.test(before)
  if (last?.inner && !VERSION.test(last.inner) && (parts.length === 1 || (before && bracketed)))
    t = last.inner
  t = t.replace(CREDIT_AT_END, '')
  t = t.trim().replace(FORMAT_AT_END, '')
  t = t.replace(BARE_VERSION, (_, dashed: string, bare: string) => ` (${dashed ?? bare})`)
  t = dropParens(oneLanguage(t), isNoise)
  // « Surfin' (Surfin' (Lee Know, Changbin, Felix)) ».
  const [head] = pieces(t)
  if (head?.inner === null && head.text.trim().length > 2)
    t = dropParens(t, (inner) => inner.startsWith(head.text.trim()) && !/\bver\b/i.test(inner))
  if (!quoted) t = withoutTranslation(t)
  // « Bite Me [Japanese Ver.] » et « Bite Me (Japanese Ver.) » : une seule façon de l'écrire.
  t = t.replace(/(?<=\S)\s*\[\s*([^[\]]*?)\s*\]/g, (raw, inner: string) =>
    VERSION.test(inner) ? ` (${inner})` : raw,
  )
  return tidy(t) || tidy(name) || name
}

/**
 * Un nom encore chargé après nettoyage : étiquette, parenthèse coupée, crochet oublié, ou trop
 * long pour une vignette. Relevé chaque jour, pour qu'une nouvelle façon d'écrire se voie avant
 * d'arriver par une capture d'écran.
 */
export function isClumsySongName(name: string): boolean {
  return (
    name.length > 60 ||
    CLUMSY.test(name) ||
    LEFT_OVER.test(name) ||
    name.split('(').length !== name.replace(/:\)$/, '').split(')').length
  )
}
const CLUMSY = new RegExp(`(?<![\\w/])${LABEL}(?![\\w/])`, 'i')
/** « (Japanese ver.) » seul, un crochet, un guillemet ou un séparateur resté au bord. */
const LEFT_OVER = /^\([^()]*\)$|[【】❮❯《》「」『』〈〉[\]"“”]|\s_|_\s|^[-–—:/,.&]\s|\s[-–—:/,]$/

const compactName = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
