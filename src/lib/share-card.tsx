import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import sharp from 'sharp'
import { formatKst } from '@/lib/events/date'
import { isMainOrNonMv } from '@/lib/events/queries'
import { displayEventTitle } from '@/lib/events/title'
import { extractYouTubeId } from '@/lib/events/youtube-id'
import { readCredit, type PhotoCredit } from '@/lib/images/portraits'
import { shareCrop } from '@/lib/images/cloudinary'
import { createPublicClient } from '@/lib/supabase/public'

export const SHARE_SIZE = { width: 1200, height: 630 }
export const SHARE_TYPE = 'image/jpeg'
const PHOTO_WIDTH = 640
const PADDING = 64
const TITLE_HEIGHT = 262

// Les chemins sont écrits en entier : c'est à ça que Vercel reconnaît les fichiers à emporter.
const loadFonts = () =>
  Promise.all([
    readFile(join(process.cwd(), 'assets/fonts/geist-500.woff')),
    readFile(join(process.cwd(), 'assets/fonts/bricolage-grotesque-800.woff')),
  ])

export type SharePhoto = { url: string; credit?: PhotoCredit | null }

/** La vignette d'un clip : la grande n'existe pas pour toutes les vidéos. */
export const clipPhotos = (url: string | null | undefined): SharePhoto[] => {
  const id = extractYouTubeId(url)
  const sizes = id ? ['hq720', 'hqdefault'] : []
  return sizes.map((size) => ({ url: `https://i.ytimg.com/vi/${id}/${size}.jpg` }))
}

/** L'image d'un artiste. Celle d'un soliste est parfois une photo libre : elle vient créditée. */
export function artistPhoto(artist: {
  image_url: string | null
  members: { photo_url: string | null; photo_credit: unknown }[]
}): SharePhoto[] {
  if (!artist.image_url) return []
  const own = artist.members.find(({ photo_url }) => photo_url === artist.image_url)
  return [{ url: artist.image_url, credit: readCredit(own?.photo_credit) }]
}

/** La première qui arrive. Aucune : la carte s'en passe, plutôt que de ne rien montrer. */
async function firstPhoto(photos: readonly SharePhoto[]) {
  for (const { url, credit } of photos) {
    const response = await fetch(shareCrop(url, PHOTO_WIDTH, SHARE_SIZE.height), {
      signal: AbortSignal.timeout(6000),
    }).catch(() => null)
    const type = response?.headers.get('content-type')
    // `next/og` ne lit ni le WebP ni l'AVIF.
    if (!response?.ok || !type || !/^image\/(?:jpeg|png)/.test(type)) continue
    const bytes = Buffer.from(await response.arrayBuffer())
    return { src: `data:${type};base64,${bytes.toString('base64')}`, credit }
  }
  return null
}

/** « SM Entertainment · since 2020 ». */
export const career = (artist: { agency: string | null; debut_date: string | null }) =>
  [artist.agency, artist.debut_date && `since ${artist.debut_date.slice(0, 4)}`]
    .filter(Boolean)
    .join(' · ')

/** Le prochain album ou clip d'un artiste, et son jour à Séoul. */
export async function nextComeback(artist: { id: string; name: string }) {
  const { data: next } = await createPublicClient()
    .from('events')
    .select('title, start_at, type')
    .eq('group_id', artist.id)
    .in('type', ['mv', 'release'])
    .or(isMainOrNonMv)
    .gte('start_at', new Date().toISOString())
    .neq('status', 'cancelled')
    .eq('hidden', false)
    .order('start_at', { ascending: true })
    .limit(1)
    .maybeSingle()
  return (
    next && {
      title: displayEventTitle(next.title, artist.name, null, next.type),
      day: formatKst(next.start_at, 'en', { month: 'short', day: 'numeric', year: 'numeric' }),
    }
  )
}

/** Largeur d'un caractère de Bricolage en gras, en « em » (mesurée sur la police). */
const widthOfLetter = (c: string) => {
  if (c >= '\u1100') return 1
  if (/[mwMW]/.test(c)) return 0.92
  if (/[ijltfrIJ1.,:;!'’()-]/.test(c)) return 0.36
  return /[A-Z0-9&#]/.test(c) ? 0.68 : 0.59
}
const widthOf = (word: string) => [...word].reduce((sum, c) => sum + widthOfLetter(c), 0)
const SPACE = 0.2

/** La plus grande taille où aucun mot ne déborde, et où les lignes tiennent sous la date. */
export function titleSize(title: string, room: number): number {
  const words = title.split(/\s+/).map(widthOf)
  const fits = (size: number) => {
    let [lines, used] = [1, 0]
    for (const word of words) {
      const wider = used ? used + SPACE + word : word
      if (wider * size <= room) used = wider
      else [lines, used] = [lines + Math.ceil((word * size) / room), word]
    }
    return Math.max(...words) * size <= room && lines * size <= TITLE_HEIGHT
  }
  let size = 128
  while (size > 44 && !fits(size)) size -= 4
  return size
}

/**
 * L'image d'une page partagée sur X, Discord ou KakaoTalk : de quoi il s'agit, qui, quand, et la
 * photo. En anglais : celui qui la voit n'est pas celui qui partage.
 */
export async function shareCard({
  kicker,
  title,
  line,
  photos = [],
}: {
  /** « Comeback · Jan 27, 2027 ». */
  kicker: string
  title: string
  line?: string | null
  /** De la meilleure à la plus sûre. */
  photos?: readonly SharePhoto[]
}) {
  const [photo, [text, heading]] = await Promise.all([firstPhoto(photos), loadFonts()])
  const shownTitle = title.length > 64 ? `${title.slice(0, 62).trimEnd()}…` : title
  const room = SHARE_SIZE.width - 2 * PADDING - (photo ? PHOTO_WIDTH - 110 : 0)
  const drawn = new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        backgroundColor: '#0b0d12',
        backgroundImage:
          'linear-gradient(120deg, rgba(125,122,255,0.34), rgba(63,224,184,0.10) 48%, rgba(11,13,18,0) 72%)',
        color: '#f4f3fa',
        fontFamily: 'Geist',
      }}
    >
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
        <img
          src={photo.src}
          width={PHOTO_WIDTH}
          height={SHARE_SIZE.height}
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            objectFit: 'cover',
            // La photo sort du fond, au lieu d'être collée dessus.
            maskImage: 'linear-gradient(90deg, transparent, black 42%)',
          }}
        />
      )}
      <div
        style={{
          width: room + PADDING,
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: `56px 0 52px ${PADDING}px`,
        }}
      >
        <div style={{ display: 'flex', fontSize: 30, color: '#3fe0b8' }}>{kicker}</div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              display: 'flex',
              fontFamily: 'Bricolage',
              fontSize: titleSize(shownTitle, room),
              lineHeight: 1.02,
              letterSpacing: '-0.03em',
            }}
          >
            {shownTitle}
          </div>
          {line && (
            <div style={{ display: 'flex', marginTop: 20, fontSize: 36, color: '#cbc9d8' }}>
              {line.length > 80 ? `${line.slice(0, 78).trimEnd()}…` : line}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', fontSize: 28 }}>
          <div
            style={{
              width: 46,
              height: 46,
              marginRight: 16,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 12,
              backgroundColor: '#7d7aff',
              color: '#0b0d12',
              fontFamily: 'Bricolage',
              fontSize: 27,
            }}
          >
            K
          </div>
          <div style={{ display: 'flex', fontFamily: 'Bricolage', marginRight: 14 }}>Stage</div>
          <div style={{ display: 'flex', color: '#9a98ac' }}>your k-pop calendar</div>
        </div>
      </div>
      {photo?.credit && (
        <div
          style={{
            position: 'absolute',
            right: 16,
            bottom: 12,
            padding: '3px 9px',
            borderRadius: 6,
            backgroundColor: 'rgba(11,13,18,0.66)',
            fontSize: 17,
            color: '#e4e3ee',
          }}
        >
          {`Photo: ${photo.credit.author}, ${photo.credit.license}, cropped`}
        </div>
      )}
    </div>,
    {
      ...SHARE_SIZE,
      fonts: [
        { name: 'Geist', data: text, weight: 500 },
        { name: 'Bricolage', data: heading, weight: 800 },
      ],
    },
  )
  // `next/og` ne sait faire que du PNG : 800 Ko avec une photo, et WhatsApp n'en montre pas plus de
  // 600. En JPEG, dix fois moins.
  const jpeg = await sharp(Buffer.from(await drawn.arrayBuffer()))
    .jpeg({ quality: 84, mozjpeg: true })
    .toBuffer()
  return new Response(new Uint8Array(jpeg), {
    headers: {
      'content-type': SHARE_TYPE,
      // Un lien collé dans un salon est ouvert par des centaines de robots à la fois.
      'cache-control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  })
}
