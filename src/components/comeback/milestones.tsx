import { shortDate } from '@/lib/events/date'
import type { Milestone, MilestoneKind } from '@/lib/comebacks/story'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

const LABELS = {
  teaser: 'First teaser',
  release: 'Release',
  stage: 'First stage',
  win: 'First win',
} as const satisfies Record<MilestoneKind, string>

/** Le comeback d'un trait : premier teaser, sortie, premier passage, première victoire. */
export function Milestones({ steps, today }: { steps: readonly Milestone[]; today: string }) {
  const t = useT()
  if (steps.length === 0) return null
  return (
    <ol className="grid auto-cols-fr grid-flow-col py-1">
      {steps.map(({ kind, day }, i) => {
        const isAhead = day > today
        return (
          <li key={kind} className="relative flex flex-col items-center gap-1 px-1 text-center">
            {i > 0 && (
              <span
                className={cn(
                  'absolute top-[6px] right-1/2 left-[-50%] h-px',
                  isAhead ? 'bg-border' : 'bg-foreground/50',
                )}
                aria-hidden
              />
            )}
            <span className="relative flex size-[13px] items-center justify-center" aria-hidden>
              <span
                className={cn(
                  'rounded-full',
                  kind === 'release' ? 'size-[13px]' : 'size-[9px]',
                  isAhead
                    ? 'border-muted-foreground bg-page border-2'
                    : kind === 'win'
                      ? 'bg-amber'
                      : 'bg-foreground',
                )}
              />
            </span>
            <span className="text-muted-foreground mt-1 text-[11px] leading-tight">
              {t(LABELS[kind])}
            </span>
            <time dateTime={day} className="tabular text-xs font-semibold">
              {shortDate(`${day}T00:00:00Z`, t.locale, 'UTC')}
            </time>
          </li>
        )
      })}
    </ol>
  )
}
