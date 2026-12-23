import { RequestResetForm } from '@/components/auth/request-reset-form'
import { useT } from '#i18n'
import { getT } from '@/lib/i18n/server'

export async function generateMetadata() {
  const t = await getT()
  return { title: t('Reset password') }
}

export default function ResetPasswordPage() {
  const t = useT()
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6">
      <div className="mx-auto max-w-sm space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">{t('Reset password')}</h1>
          <p className="text-muted-foreground text-sm">
            {t('Enter your email and we’ll send you a code to set a new password.')}
          </p>
        </div>
        <RequestResetForm />
      </div>
    </div>
  )
}
