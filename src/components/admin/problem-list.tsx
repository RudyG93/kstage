import { ArrowRightIcon, ChevronDownIcon } from 'lucide-react'
import Link from '@/components/ui/link'
import type { HealthCheck } from '@/lib/health/checks'
import type { Remedy } from '@/lib/health/remedies'
import { adminNumber } from '@/lib/admin/format'
import { RunRobot } from './run-robot'

interface Problem extends HealthCheck {
  remedy: Remedy
  /** Minutes avant de pouvoir relancer le robot qui répare. */
  waitMinutes: number
}

/** Une ligne par problème : combien, puis au clic quoi faire et des exemples. */
export function ProblemList({ problems }: { problems: readonly Problem[] }) {
  return (
    <ul className="bg-card divide-y overflow-hidden rounded-xl border">
      {problems.map(({ id, label, count, sample, remedy, waitMinutes }) => (
        <li key={id}>
          <details className="group">
            <summary className="hover:bg-hover flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-2 text-sm [&::-webkit-details-marker]:hidden">
              <span className="tabular w-9 shrink-0 text-right font-bold">
                {adminNumber(count)}
              </span>
              <span className="min-w-0 flex-1">{label}</span>
              <ChevronDownIcon
                className="text-muted-foreground size-4 shrink-0 transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <div className="space-y-3 px-4 pt-1 pb-4">
              <p className="text-muted-foreground text-sm">{remedy.note}</p>
              {remedy.kind === 'one_click' && (
                <div className="flex flex-wrap items-center gap-y-1">
                  <RunRobot cron={remedy.cron} waitMinutes={waitMinutes} label="Lancer le robot" />
                </div>
              )}
              {remedy.kind === 'here' && (
                <Link
                  href={remedy.href}
                  className="text-primary inline-flex items-center gap-1 text-sm font-semibold hover:underline"
                >
                  {remedy.linkLabel}
                  <ArrowRightIcon className="size-4" aria-hidden />
                </Link>
              )}
              {sample.length > 0 && (
                <ul className="bg-secondary text-muted-foreground space-y-1 rounded-lg p-3 text-xs">
                  {sample.map((line, i) => (
                    <li key={`${i}-${line}`} className="break-words">
                      {line}
                    </li>
                  ))}
                  {count > sample.length && (
                    <li>… et {adminNumber(count - sample.length)} de plus</li>
                  )}
                </ul>
              )}
            </div>
          </details>
        </li>
      ))}
    </ul>
  )
}
