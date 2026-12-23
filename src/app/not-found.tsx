import Link from '@/components/ui/link'
import { buttonVariants } from '@/components/ui/button'
import { useT } from '#i18n'
import { getT } from '@/lib/i18n/server'

export async function generateMetadata() {
  const t = await getT()
  return { title: t('Page not found') }
}

export default function NotFound() {
  const t = useT()
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-6 px-4 py-24 text-center">
      <p className="text-muted-foreground tabular text-sm">404</p>
      <div className="space-y-2">
        <h1 className="font-heading text-3xl font-bold tracking-tight">{t('Page not found')}</h1>
        <p className="text-muted-foreground text-sm">
          {t('This page doesn’t exist or has moved.')}
        </p>
      </div>
      <Link href="/" className={buttonVariants()}>
        {t('Back to home')}
      </Link>
    </div>
  )
}
