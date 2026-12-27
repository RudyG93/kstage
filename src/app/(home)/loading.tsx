import { Skeleton } from '@/components/ui/skeleton'

/** Mêmes blocs que l'accueil, aux mêmes tailles : rien ne bouge à l'arrivée. */
export default function Loading() {
  return (
    <div
      className="mx-auto min-h-svh w-full max-w-6xl space-y-6 py-4 md:space-y-8 md:px-4 md:py-6"
      aria-hidden
    >
      <div className="flex gap-3 overflow-hidden px-3 pt-6 pb-6 md:px-0">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="size-[68px] shrink-0 rounded-full" />
        ))}
      </div>
      <Skeleton className="h-[min(118vw,480px)] w-full rounded-none md:h-[440px] md:rounded-xl" />
      <div className="grid grid-cols-1 gap-8 px-3 md:px-0 lg:grid-cols-2 lg:gap-12">
        <Skeleton className="h-72 w-full rounded-lg" />
        <Skeleton className="h-72 w-full rounded-lg" />
      </div>
    </div>
  )
}
