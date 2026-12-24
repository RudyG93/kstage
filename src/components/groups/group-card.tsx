import type { ReactNode } from 'react'
import Image from 'next/image'
import type { Route } from 'next'
import Link from '@/components/ui/link'
import { FollowButton } from '@/components/follow-button'
import { faceCrop } from '@/lib/images/cloudinary'
import { formatDDay } from '@/lib/events/date'
import { EVENT_TYPE_COLORS, EVENT_TYPE_LABELS } from '@/lib/events/labels'
import { activityLabel, type ActivityStatus } from '@/lib/groups/activity'
import { groupHref } from '@/lib/events/href'
import type { GroupSummary } from '@/lib/groups/queries'
import type { Database } from '@/types/database'
import { useT } from '#i18n'

export type NextEventInfo = {
  type: Database['public']['Enums']['event_type']
  start_at: string
}

/**
 * Sous-ensemble de GroupSummary réellement affiché par la tuile — les pages
 * qui sérialisent des listes vers des composants client (ex. /groups, 172
 * items) ne doivent embarquer QUE ces champs (audit perf 2026-08-20 : 550 Ko
 * de HTML dont 127 Ko de flight RSC, chaque item sérialisé 3×).
 */
export type GroupCardData = Pick<
  GroupSummary,
  'id' | 'slug' | 'artist_slug' | 'name' | 'color_hex' | 'image_url'
>

/**
 * Tuile groupe carrée Data Desk (§7.5) : photo + scrim vers --page, nom
 * Bricolage 15/800, ligne statut (dot type + « COMEBACK D-2 »), cœur 28px.
 * `href` optionnel pointe `/artists/[memberSlug]` côté tab Solo.
 */
export function GroupCard({
  group,
  isFollowing,
  timeZone,
  href,
  nextEvent,
  activity,
  note,
  priority = false,
  eager = false,
}: {
  group: GroupCardData
  isFollowing: boolean
  timeZone: string
  href?: Route
  nextEvent?: NextEventInfo | null
  /** Statut d'activité (2026-08-21) : badge discret sur les artistes en pause
      ou inactifs — rien sur les actifs, pour ne pas surcharger la grille. */
  activity?: ActivityStatus
  /** Remplace la ligne de statut : « Clip sorti · il y a 2 j ». */
  note?: ReactNode
  /** Tuile au-dessus de la fold : désactive le lazy-load (LCP, audit 2026-08-20). */
  priority?: boolean
  /** L'image se charge dès que la tuile existe, sans attendre qu'elle approche. */
  eager?: boolean
}) {
  const t = useT()
  const img = group.image_url ? faceCrop(group.image_url, 600, 600) : null
  const statusColor = nextEvent ? EVENT_TYPE_COLORS[nextEvent.type] : null
  const statusLabel = nextEvent
    ? nextEvent.type === 'mv' || nextEvent.type === 'release'
      ? t('Comeback {dday}', { dday: formatDDay(nextEvent.start_at, timeZone, t) })
      : `${t(EVENT_TYPE_LABELS[nextEvent.type])} ${formatDDay(nextEvent.start_at, timeZone, t)}`
    : null

  const activityText = activityLabel(activity ?? 'active')

  return (
    <div
      className="group hover:border-border bg-muted relative aspect-square overflow-hidden rounded-xl border transition"
      // La couleur du groupe tient la place de la photo pendant qu'elle arrive.
      style={group.color_hex ? { backgroundColor: `${group.color_hex}55` } : undefined}
    >
      {img ? (
        <Image
          src={img}
          alt=""
          aria-hidden
          fill
          priority={priority}
          loading={eager && !priority ? 'eager' : undefined}
          // `unoptimized` RETIRE (perf 2026-08-22) : il supprimait le srcset, et
          // la tuile — 176,5 px de large en mobile — telechargeait la version
          // 600 px, 44 Ko la, pour ~10 Ko utiles. Le loader Cloudinary reecrit
          // simplement la largeur dans l'URL que `faceCrop` a deja construite,
          // donc aucune transformation supplementaire n'est facturee.
          // Le tiers de l'écran pour une tuile qui en occupe la moitié : 2 points
          // par pixel au lieu de 3, invisible à l'œil et deux fois moins lourd.
          sizes="(min-width: 768px) 240px, 33vw"
          className="object-cover object-center transition-transform duration-300 group-hover:scale-105"
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center text-3xl font-bold text-white"
          style={
            group.color_hex
              ? { background: `linear-gradient(150deg, ${group.color_hex}, ${group.color_hex}55)` }
              : undefined
          }
          aria-hidden
        >
          {!group.color_hex && <span className="bg-hover absolute inset-0" aria-hidden />}
          <span className="font-heading relative">{group.name[0]}</span>
        </div>
      )}

      {/* Scrim bas vers --page (§7.5). */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, transparent 35%, color-mix(in srgb, var(--page) 92%, transparent))',
        }}
        aria-hidden
      />

      {/* zone cliquable plein cadre (sous le cœur) */}
      <Link
        href={href ?? (groupHref(group) as Route)}
        aria-label={group.name}
        className="focus-visible:ring-ring/60 absolute inset-0 rounded-xl outline-none focus-visible:ring-2"
      />

      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-2.5">
        <p
          className="font-heading truncate text-[14px] font-extrabold"
          style={{ textShadow: '0 2px 16px color-mix(in srgb, var(--page) 50%, transparent)' }}
        >
          {group.name}
        </p>
        {note && <div className="mt-0.5">{note}</div>}
        {!note && !statusLabel && activityText && (
          <p className="mt-0.5">
            <span className="label-data-inline text-faint text-[11px]">{t(activityText)}</span>
          </p>
        )}
        {!note && statusLabel && statusColor && (
          <p className="mt-0.5 flex items-center gap-1.5">
            <span
              className="size-[4px] shrink-0 rounded-full"
              style={{ backgroundColor: statusColor }}
              aria-hidden
            />
            <span className="tabular text-[11px] font-semibold" style={{ color: statusColor }}>
              {statusLabel}
            </span>
          </p>
        )}
      </div>

      <div className="absolute top-2 right-2 z-10">
        <FollowButton groupId={group.id} initialFollowing={isFollowing} iconOnly />
      </div>
    </div>
  )
}
