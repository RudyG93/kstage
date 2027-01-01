'use client'

import { useActionState, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Avatar } from '@/components/avatar'
import { Button } from '@/components/ui/button'
import { AvatarCropper } from './avatar-cropper'
import { updateProfile, updateAvatar, type ProfileState } from '@/lib/profiles/actions'
import { USERNAME_MIN, USERNAME_MAX } from '@/lib/profiles/validation'
import { FormError, inputClass } from '@/components/ui/form'
import { useT } from '#i18n'
import type { PlainMessage } from '@/lib/i18n/translate'

// Liste IANA complète (le <select> natif est searchable au clavier).
const TIME_ZONES = Intl.supportedValuesOf('timeZone')

export function AccountForm({
  email,
  username,
  avatarUrl,
  timeZone,
}: {
  email: string
  username: string
  avatarUrl: string | null
  /** Vide : celui de l'appareil. */
  timeZone: string | null
}) {
  const t = useT()
  const router = useRouter()
  const [state, formAction, pending] = useActionState<ProfileState, FormData>(updateProfile, null)
  const usernameError = state !== null && 'error' in state ? state.error : null
  const ok = state !== null && 'ok' in state

  const [currentAvatar, setCurrentAvatar] = useState<string | null>(avatarUrl)
  const [avatarError, setAvatarError] = useState<PlainMessage | null>(null)
  const [avatarPending, startAvatar] = useTransition()

  function handleCropped(blob: Blob) {
    const localUrl = URL.createObjectURL(blob)
    const previous = currentAvatar
    setAvatarError(null)
    setCurrentAvatar(localUrl) // aperçu optimiste, immédiat

    startAvatar(async () => {
      const fd = new FormData()
      fd.append('avatar', new File([blob], 'avatar.jpg', { type: 'image/jpeg' }))
      const res = await updateAvatar(fd)
      URL.revokeObjectURL(localUrl)
      if ('error' in res) {
        setCurrentAvatar(previous) // revert
        setAvatarError(res.error)
        return
      }
      setCurrentAvatar(res.avatarUrl)
      router.refresh() // met à jour l'avatar du header en arrière-plan
    })
  }

  return (
    <div className="bg-card space-y-6 rounded-lg border p-6">
      <div className="flex items-center gap-4">
        <Avatar
          email={email}
          username={username || undefined}
          avatarUrl={currentAvatar}
          size={64}
        />
        <div className="space-y-1.5">
          <p className="text-sm font-medium">{t('Avatar')}</p>
          <AvatarCropper onCropped={handleCropped} />
          <p className="text-muted-foreground text-xs">
            {avatarPending ? t('Saving…') : t('PNG, JPEG or WebP, up to 2 MB · saved instantly.')}
          </p>
        </div>
      </div>

      {avatarError && <FormError>{t(avatarError)}</FormError>}

      <form action={formAction} className="border-border space-y-5 border-t pt-6">
        <div className="space-y-1.5">
          <label htmlFor="username" className="text-sm font-medium">
            {t('Username')}
          </label>
          <input
            id="username"
            name="username"
            type="text"
            required
            minLength={USERNAME_MIN}
            maxLength={USERNAME_MAX}
            defaultValue={username}
            placeholder="your_handle"
            aria-invalid={usernameError !== null || undefined}
            className={inputClass}
          />
          <p className="text-muted-foreground text-xs">
            {t('{min}–{max} characters · letters, numbers and underscores.', {
              min: USERNAME_MIN,
              max: USERNAME_MAX,
            })}
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="timezone" className="text-sm font-medium">
            {t('Timezone')}
          </label>
          <select
            id="timezone"
            name="timezone"
            defaultValue={timeZone ?? ''}
            className={inputClass}
          >
            <option value="">{t('Automatic, from your device')}</option>
            {TIME_ZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          <p className="text-muted-foreground text-xs">
            {t('Times, D-days, your calendar and your reminders follow this timezone.')}
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="email" className="text-sm font-medium">
            {t('Email')}
          </label>
          <input
            id="email"
            type="email"
            value={email}
            disabled
            className={`${inputClass} opacity-50`}
          />
        </div>

        {usernameError && <FormError>{t(usernameError)}</FormError>}
        {ok && (
          <p role="status" className="text-teal text-sm">
            {t('Changes saved.')}
          </p>
        )}

        <Button type="submit" disabled={pending} className="w-full">
          {pending ? t('Saving…') : t('Save changes')}
        </Button>
      </form>
    </div>
  )
}
