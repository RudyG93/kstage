import type { ReactNode } from 'react'

/** Un titre, une phrase qui dit à quoi ça sert, le contenu. */
export function AdminSection({
  title,
  count,
  hint,
  children,
}: {
  title: string
  count?: number
  hint?: string
  children: ReactNode
}) {
  return (
    <section className="mt-8">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        {title}
        {count !== undefined && count > 0 && (
          <span className="tabular bg-primary/15 text-primary rounded-full px-2 py-0.5 text-xs">
            {count}
          </span>
        )}
      </h2>
      {hint && <p className="text-muted-foreground mt-0.5 text-sm">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  )
}
