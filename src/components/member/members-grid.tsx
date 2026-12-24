import Link from '@/components/ui/link'
import { MemberCard } from './member-card'
import type { MemberSummary } from '@/lib/members/queries'

/**
 * Rail horizontal de membres (Data Desk §7.6.5) : cartes 84px scrollables.
 * Caller filtre par status si besoin. Le bias du visiteur passe en tête.
 * Un membre sans photo s'affiche par son nom, jamais par une case vide.
 */
export function MembersGrid({
  members,
  groupColorHex,
  biasMemberId,
}: {
  members: MemberSummary[]
  groupColorHex: string | null
  biasMemberId?: string | null
}) {
  // Un membre qui a aussi une carrière solo a deux fiches : le bias désigne la solo.
  const isBias = (m: MemberSummary) => (m.canonical_id ?? m.id) === biasMemberId
  const pictured = members
    .filter((m) => m.photo_url)
    .sort((a, b) => Number(isBias(b)) - Number(isBias(a)))
  const unpictured = members.filter((m) => !m.photo_url)
  return (
    <>
      {pictured.length > 0 && (
        <ul className="flex scrollbar-thin gap-2.5 overflow-x-auto pb-2">
          {pictured.map((m) => (
            <li key={m.id} className="w-[84px] shrink-0">
              <MemberCard member={m} groupColorHex={groupColorHex} isBias={isBias(m)} />
            </li>
          ))}
        </ul>
      )}
      {unpictured.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {unpictured.map((m) => (
            <li key={m.id}>
              {m.slug ? (
                <Link
                  href={`/artists/${m.slug}`}
                  className="hover:bg-hover focus-visible:ring-primary/40 inline-flex min-h-8 items-center rounded-full border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2"
                >
                  {m.stage_name}
                </Link>
              ) : (
                <span className="inline-flex min-h-8 items-center rounded-full border px-3 text-xs font-medium">
                  {m.stage_name}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
