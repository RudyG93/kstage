import { Skeleton } from '@/components/ui/skeleton'

// Un profil est `noindex` : rien n'oblige à attendre de savoir s'il existe avant
// d'afficher la page (cf. PageSkeleton pour les pages que Google visite).
export default function Loading() {
  return (
    <div className="mx-auto min-h-svh w-full max-w-3xl space-y-3 px-3 py-4 md:px-4 md:py-6">
      <div className="flex items-center gap-4">
        <Skeleton className="size-16 shrink-0 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-3 w-28" />
        </div>
      </div>
      <Skeleton className="h-16 w-full rounded-lg" />
      <Skeleton className="h-40 w-full rounded-lg" />
    </div>
  )
}
