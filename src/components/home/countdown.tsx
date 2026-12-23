'use client'

import { useEffect, useState } from 'react'
import { useHydrated } from '@/hooks/use-hydrated'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

function partsMs(targetIso: string) {
  const diff = Math.max(0, new Date(targetIso).getTime() - Date.now())
  const totalSec = Math.floor(diff / 1000)
  return {
    days: Math.floor(totalSec / 86_400),
    hours: Math.floor((totalSec % 86_400) / 3600),
    min: Math.floor((totalSec % 3600) / 60),
    sec: totalSec % 60,
  }
}

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * Countdown Data Desk (§7.1.3, §8) — tick 1s, chiffres zéro-paddés.
 * - `cells` (défaut) : 4 cellules D/H/M/S, secondes en primary (hero, landing).
 * - `inline` : « in 07:22:14 » teal (listes du calendrier).
 * - `clock` : l'horloge nue, dans la typo du parent (affiche, le jour J).
 */
export function Countdown({
  targetIso,
  variant = 'cells',
}: {
  targetIso: string
  variant?: 'cells' | 'inline' | 'clock'
}) {
  const t = useT()
  const hydrated = useHydrated()
  const [, tick] = useState(0)

  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [])

  const p = partsMs(targetIso)

  if (variant === 'clock') {
    if (!hydrated) return t('D-DAY')
    return `${pad(p.days * 24 + p.hours)}:${pad(p.min)}:${pad(p.sec)}`
  }

  if (variant === 'inline') {
    // Event déjà passé (ou pile maintenant) : rien à décompter.
    if (hydrated && p.days === 0 && p.hours === 0 && p.min === 0 && p.sec === 0) return null
    const hoursTotal = p.days * 24 + p.hours
    return (
      <span className="tabular text-teal text-xs font-semibold">
        {hydrated
          ? t('in {time}', { time: `${pad(hoursTotal)}:${pad(p.min)}:${pad(p.sec)}` })
          : t('soon')}
      </span>
    )
  }

  const cells = [
    { value: p.days, label: t('D') },
    { value: p.hours, label: 'H' },
    { value: p.min, label: 'M' },
    { value: p.sec, label: 'S', accent: true },
  ]

  return (
    <div className="flex gap-1.5">
      {cells.map((c) => (
        <div
          key={c.label}
          className="bg-background/60 flex w-[49px] flex-col items-center rounded-md border py-1.5"
        >
          <span
            className={cn(
              'tabular text-[21px] leading-none font-bold',
              c.accent ? 'text-primary' : 'text-foreground',
            )}
          >
            {hydrated ? pad(c.value) : '--'}
          </span>
          <span className="label-data-inline text-faint mt-1 text-[11px]">{c.label}</span>
        </div>
      ))}
    </div>
  )
}
