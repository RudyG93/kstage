import { Skeleton } from '@/components/ui/skeleton'

export function BodySkeleton() {
  return (
    <div className="min-h-svh space-y-3" aria-hidden>
      <Skeleton className="h-28 w-full rounded-lg" />
      <Skeleton className="h-40 w-full rounded-lg" />
    </div>
  )
}
