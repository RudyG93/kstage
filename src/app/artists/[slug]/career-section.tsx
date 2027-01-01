import type { Route } from 'next'
import Link from '@/components/ui/link'
import { groupHref } from '@/lib/events/href'
import { departure } from '@/lib/members/departure'
import type { getCareerPath } from '@/lib/members/queries'
import { useT } from '#i18n'

export const STATUS_LABELS = {
  active: null,
  former: 'Former member',
  pre_debut: 'Pre-debut',
  deceased: 'In memoriam',
} as const

type CareerStep = Awaited<ReturnType<typeof getCareerPath>>[number]

// `currentSlug` : une étape de carrière qui désigne la page COURANTE ne doit
// pas être un lien. C'est le cas de l'étape solo d'un soliste — /groups/<slug>
// redirige vers /artists/<slug>, donc le lien pointait sur lui-même. Et « Nayeon — Actif »
// n'y disait rien : c'est sa carrière en solo.
export function CareerSection({
  career,
  currentSlug,
}: {
  career: CareerStep[]
  currentSlug: string
}) {
  const t = useT()
  if (career.length <= 1) return null
  return (
    <section className="space-y-3">
      <h2 className="label-data">{t('Career')}</h2>
      <ul className="space-y-2">
        {career.map((step) => {
          const stepGroupRaw = (step as { groups: unknown }).groups
          const stepGroup = (Array.isArray(stepGroupRaw) ? stepGroupRaw[0] : stepGroupRaw) as {
            slug: string
            artist_slug: string | null
            name: string
            color_hex: string | null
          } | null
          if (!stepGroup) return null
          const label = t(STATUS_LABELS[step.status] ?? 'Active')
          const target = groupHref(stepGroup)
          const isSelf = target === `/artists/${currentSlug}`
          return (
            <li key={step.id} className="text-sm">
              <span
                className="mr-2 inline-block size-2 rounded-full align-middle"
                style={{ backgroundColor: stepGroup.color_hex ?? 'var(--muted-foreground)' }}
                aria-hidden
              />
              {isSelf ? (
                <span className="font-medium">{t('Solo')}</span>
              ) : (
                <Link href={target as Route} className="font-medium hover:underline">
                  {stepGroup.name}
                </Link>
              )}
              <span className="text-muted-foreground"> — {label}</span>
              {step.former_reason && (
                <p className="text-muted-foreground mt-0.5 ml-4 text-xs">
                  {departure(step.former_reason, t)}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
