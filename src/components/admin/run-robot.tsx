'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { getRemedyRunResult, triggerRemedyCron } from '@/lib/health/actions'
import type { TriggerableCron } from '@/lib/health/remedies'
import { cn } from '@/lib/utils'

const POLL_MS = 5_000
const POLL_MAX_MS = 5 * 60_000

/** « 2 h », « 25 min ». */
const delay = (minutes: number) =>
  minutes >= 60 ? `${Math.ceil(minutes / 60)} h` : `${minutes} min`

/**
 * Lance un robot, puis attend son compte rendu et l'affiche : sans ce retour, un
 * passage sans effet ressemblerait à un succès.
 *
 * `waitMinutes` : il vient de passer, le relancer n'apporterait rien de neuf et
 * mangerait le quota gratuit de YouTube ou de Spotify.
 *
 * Rend un bouton et sa réponse, à poser dans un `flex flex-wrap`.
 */
export function RunRobot({
  cron,
  waitMinutes,
  label = 'Lancer',
}: {
  cron: TriggerableCron
  waitMinutes: number
  label?: string
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<{ text: string; failed: boolean } | null>(null)
  const since = useRef('')

  useEffect(() => {
    if (!running) return
    const startedAt = Date.now()
    const finish = (text: string, failed: boolean) => {
      clearInterval(timer)
      setRunning(false)
      setResult({ text, failed })
    }
    const timer = setInterval(async () => {
      if (Date.now() - startedAt > POLL_MAX_MS) {
        finish('Toujours en cours. Reviens dans quelques minutes.', false)
        return
      }
      const run = await getRemedyRunResult(cron, since.current).catch(() => null)
      if (!run?.done) return
      finish(run.summary ?? 'Terminé.', run.status === 'error')
      router.refresh()
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [running, cron, router])

  const launch = () =>
    startTransition(async () => {
      setResult(null)
      // 5 s de marge : l'horloge du téléphone peut avancer sur celle du serveur.
      since.current = new Date(Date.now() - 5_000).toISOString()
      const response = await triggerRemedyCron(cron)
      if ('error' in response) setResult({ text: response.error, failed: true })
      else setRunning(true)
    })

  const waiting = waitMinutes > 0 && !running
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending || running || waiting}
        onClick={launch}
      >
        {running || pending ? 'En cours…' : waiting ? `Dans ${delay(waitMinutes)}` : label}
      </Button>
      <span
        aria-live="polite"
        className={cn(
          'basis-full text-xs empty:hidden',
          result?.failed ? 'text-destructive' : 'text-muted-foreground',
        )}
      >
        {result?.text}
      </span>
    </>
  )
}
