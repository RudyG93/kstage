'use client'

import {
  EVENT_TYPE_COLORS,
  EVENT_TYPE_LABELS,
  FILTERABLE_EVENT_TYPES,
  eventTypeTint,
} from '@/lib/events/labels'
import { useCalendarFilters } from '@/components/calendar/calendar-filters'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

// Chips de filtres Calendar : rangée types (ALL + multi-toggle) +
// compteur d'events. CONTRÔLÉ par CalendarFilterProvider (2026-07-12) : la
// bascule est instantanée, plus de navigation. La rangée de portée
// « My groups / Everyone » est SUPPRIMÉE — elle doublonnait le bloc Filters
// de la sidebar (Reset / My groups), retour Rudy.
export function FilterChips() {
  const t = useT()
  const { activeTypes, toggleType, events, status } = useCalendarFilters()

  // min-h-6 : cible ≥ 24px (WCAG 2.5.8 AA) — le conteneur overflow-x-auto
  // clipperait une extension ::after (.tap-target), on garantit par la hauteur.
  const chipBase =
    'label-data-inline inline-flex min-h-6 shrink-0 items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 cursor-pointer'

  return (
    <div className="space-y-2">
      <div className="-mx-3 flex scrollbar-thin gap-1.5 overflow-x-auto px-3 md:mx-0 md:px-0">
        <button
          type="button"
          onClick={() => toggleType(null)}
          aria-pressed={activeTypes.length === 0}
          className={cn(
            chipBase,
            activeTypes.length === 0
              ? 'bg-foreground text-background'
              : 'bg-secondary text-muted-foreground hover:text-foreground',
          )}
        >
          {t('All')}
        </button>
        {FILTERABLE_EVENT_TYPES.map((type) => {
          const color = EVENT_TYPE_COLORS[type]
          const active = activeTypes.includes(type)
          return (
            <button
              key={type}
              type="button"
              onClick={() => toggleType(type)}
              aria-pressed={active}
              // Le signal actif/inactif vit sur la BORDURE, plus sur l'opacité.
              // `opacity-60` était le seul signal ET la cause des 4 dernières
              // violations AA du calendrier : à 60 %, le libellé d'une chip
              // inactive tombait à 2.14-2.21:1 en clair. Une bordure pleine
              // couleur contre une bordure à 25 % se lit aussi bien, et le
              // texte garde son contraste dans les deux états.
              className={cn(chipBase, 'transition-colors')}
              style={{
                color,
                backgroundColor: eventTypeTint(color),
                border: `1px solid ${active ? color : eventTypeTint(color, 25)}`,
              }}
            >
              <span
                className="size-[4px] rounded-full"
                style={{ backgroundColor: color }}
                aria-hidden
              />
              {t(EVENT_TYPE_LABELS[type])}
            </button>
          )
        })}
        {status === 'ready' && (
          <span className="label-data-inline text-faint tabular my-auto ml-auto shrink-0 text-[11px]">
            {t.count(events.length, '{n} event', '{n} events')}
          </span>
        )}
      </div>
    </div>
  )
}
