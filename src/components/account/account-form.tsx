'use client'

import { useActionState, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Avatar } from '@/components/avatar'
import { Button } from '@/components/ui/button'
import { AvatarCropper } from './avatar-cropper'
import { updateProfile, updateAvatar, type ProfileState } from '@/lib/profiles/actions'
import { USERNAME_MIN, USERNAME_MAX } from '@/lib/profiles/validation'
import { FormError, inputClass } from '@/components/ui/form'

// Liste IANA complète (le <select> natif est searchable au clavier).
const TIME_ZONES = Intl.supportedValuesOf('timeZone')

export function AccountForm({
  email,
  username,
  avatarUrl,
  timezone,
}: {
  email: string
  username: string
  avatarUrl: string | null
  timezone: string
}) {
  const router = useRouter()
  const [state, formAction, pending] = useActionState<ProfileState, FormData>(updateProfile, null)
  const usernameError = state !== null && 'error' in state ? state.error : null
  const ok = state !== null && 'ok' in state

  const [currentAvatar, setCurrentAvatar] = useState<string | null>(avatarUrl)
  const [avatarError, setAvatarError] = useState<string | null>(null)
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
          <p className="text-sm font-medium">Avatar</p>
          <AvatarCropper onCropped={handleCropped} />
          <p className="text-muted-foreground text-xs">
            {avatarPending ? 'Saving…' : 'PNG, JPEG or WebP, up to 2 MB · saved instantly.'}
          </p>
        </div>
      </div>

      {avatarError && <FormError>{avatarError}</FormError>}

      <form action={formAction} className="border-border space-y-5 border-t pt-6">
        <div className="space-y-1.5">
          <label htmlFor="username" className="text-sm font-medium">
            Username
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
            {USERNAME_MIN}–{USERNAME_MAX} characters · letters, numbers and underscores.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="timezone" className="text-sm font-medium">
            Timezone
          </label>
          <select id="timezone" name="timezone" defaultValue={timezone} className={inputClass}>
            {TIME_ZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          <p className="text-muted-foreground text-xs">
            Times, D-days and your calendar are shown in this timezone.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="email" className="text-sm font-medium">
            Email
          </label>
          <input
            id="email"
            type="email"
            value={email}
            disabled
            className={`${inputClass} opacity-50`}
          />
        </div>

        {usernameError && <FormError>{usernameError}</FormError>}
        {ok && (
          <p role="status" className="text-teal text-sm">
            Changes saved.
          </p>
        )}

        <Button type="submit" disabled={pending} className="w-full">
          {pending ? 'Saving…' : 'Save changes'}
        </Button>
      </form>
    </div>
  )
}
