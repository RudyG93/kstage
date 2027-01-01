import { cn } from '@/lib/utils'
import { useT } from '#i18n'

/** « Tous » ou « Mes groupes », au-dessus d'une liste. */
export function MineToggle({
  isMine,
  onChange,
}: {
  isMine: boolean
  onChange: (isMine: boolean) => void
}) {
  const t = useT()
  const choices = [
    { value: false, label: t('All groups') },
    { value: true, label: t('My groups') },
  ]
  return (
    <div className="flex gap-1.5" role="radiogroup" aria-label={t('Filter groups')}>
      {choices.map(({ value, label }) => (
        <button
          key={label}
          type="button"
          role="radio"
          aria-checked={isMine === value}
          onClick={() => onChange(value)}
          className={cn(
            'min-h-9 cursor-pointer rounded-md px-3 text-sm font-medium transition-colors',
            isMine === value
              ? 'bg-foreground text-background'
              : 'bg-secondary text-muted-foreground hover:text-foreground',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
