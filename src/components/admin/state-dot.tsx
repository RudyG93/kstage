import type { RobotState } from '@/lib/monitoring/robots'
import { cn } from '@/lib/utils'

const COLORS: Record<RobotState, string> = {
  ok: 'bg-emerald-500',
  watch: 'bg-amber-500',
  down: 'bg-red-500',
  never: 'bg-muted-foreground/40',
}

/** La couleur double toujours un texte : elle n'est jamais seule à parler. */
export function StateDot({ state }: { state: RobotState }) {
  return (
    <span
      className={cn('block size-2.5 shrink-0 rounded-full', COLORS[state])}
      aria-hidden="true"
    />
  )
}
