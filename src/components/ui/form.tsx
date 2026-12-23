import { AlertCircle } from 'lucide-react'

/** Style commun des champs de formulaire (input et select). */
export const inputClass =
  'h-9 w-full rounded-lg border bg-background px-3 text-base md:text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/30'

/** Message d'erreur d'un formulaire, annoncé aux lecteurs d'écran. */
export function FormError({ children }: { children: string }) {
  return (
    <p
      role="alert"
      className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg border p-3 text-sm"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  )
}
