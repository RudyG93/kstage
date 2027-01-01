'use client'

import { useEffect } from 'react'
import { rememberDeviceTimeZone } from '@/lib/profiles/actions'
import { reachable } from '@/lib/reachable'

/**
 * Note au compte l'heure de l'appareil. Les rappels, le résumé et l'agenda du téléphone partent
 * sans navigateur pour la demander : sans elle, tout le monde était à l'heure de Séoul, alors
 * que l'écran promet « à ton heure ».
 */
export function RememberTimeZone({ known }: { known: string | null }) {
  useEffect(() => {
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (here && here !== known) void reachable(rememberDeviceTimeZone)(here)
  }, [known])
  return null
}
