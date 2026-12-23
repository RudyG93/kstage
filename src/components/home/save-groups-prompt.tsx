import { AuthLink } from '@/components/auth/auth-link'
import { buttonVariants } from '@/components/ui/button'

/** Pour qui suit des groupes sans compte : ce que l'inscription apporte. */
export function SaveGroupsPrompt() {
  return (
    <section className="border-primary/30 bg-primary/5 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border p-3.5">
      <div className="min-w-0 flex-1 basis-56 space-y-0.5">
        <h2 className="text-sm font-semibold">Keep your groups, get reminders</h2>
        <p className="text-muted-foreground text-xs leading-relaxed text-pretty">
          They&apos;re only saved in this browser. A free account keeps them on every device and
          pings you before each drop.
        </p>
      </div>
      <AuthLink href="/signup" className={buttonVariants({ size: 'sm' })}>
        Create account
      </AuthLink>
    </section>
  )
}
