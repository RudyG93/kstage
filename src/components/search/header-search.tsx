'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { Route } from 'next'
import Link from '@/components/ui/link'
import Image from 'next/image'
import { SearchIcon } from 'lucide-react'
import { faceCrop } from '@/lib/images/cloudinary'
import { dayMonthYear, eventZone, shortDate } from '@/lib/events/date'
import { eventHref } from '@/lib/events/href'
import { artistOf } from '@/lib/events/listen'
import type { UpcomingEvent } from '@/lib/events/queries'
import { displayEventTitle, displaySongTitle } from '@/lib/events/title'
import type { FoundMember } from '@/lib/search/queries'
import {
  filterGroups,
  instantGroupHref,
  loadGroups,
  type InstantGroup,
} from '@/components/search/instant-groups'
import { useT } from '#i18n'

interface Mv {
  slug: string | null
  title: string
  group: string
  artist: string
  videoId: string | null
}

interface QuickAnswer {
  members: FoundMember[]
  mvs: Mv[]
  events: UpcomingEvent[]
}

/**
 * Recherche live du header (desktop). Segment GROUPES filtré 100 % côté client
 * (liste servie une fois par /api/search/groups, ~150 entrées) → résultats
 * instantanés sans round-trip ; le cold start du lambda ne se ressent plus sur
 * les recherches de groupe (« aespa »). Segment MVs = /api/search/quick
 * (debounce 250 ms, non embarquable). Enter = page /search?q=.
 */
export function HeaderSearch() {
  const t = useT()
  const router = useRouter()
  const [q, setQ] = useState('')
  const [groupResults, setGroupResults] = useState<InstantGroup[]>([])
  const [mvResults, setMvResults] = useState<Mv[]>([])
  const [memberResults, setMemberResults] = useState<FoundMember[]>([])
  const [eventResults, setEventResults] = useState<UpcomingEvent[]>([])
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  // La recherche dont on attend la réponse. Entrée, un clic ou une autre lettre y met fin : sans
  // ça, la réponse arrivait après coup et rouvrait la liste par-dessus la page ouverte.
  const waiting = useRef<AbortController>(null)

  function close() {
    waiting.current?.abort()
    setOpen(false)
  }

  function closeAndReset() {
    close()
    setQ('')
  }

  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [])

  function onChange(next: string) {
    setQ(next)
    waiting.current?.abort()
    const needle = next.trim()
    if (needle.length < 2) {
      setGroupResults([])
      setMemberResults([])
      setEventResults([])
      setMvResults([])
      setOpen(false)
      return
    }
    waiting.current = new AbortController()
    const { signal } = waiting.current
    // Les groupes : la liste est dans le navigateur, la réponse est immédiate.
    void loadGroups().then((groups) => {
      if (signal.aborted) return
      setGroupResults(filterGroups(groups, needle))
      setOpen(true)
    })
    // Le reste vient du serveur, quand la frappe s'arrête.
    setTimeout(async () => {
      if (signal.aborted) return
      const data = await fetch(`/api/search/quick?q=${encodeURIComponent(needle)}`, { signal })
        .then((res) => (res.ok ? (res.json() as Promise<QuickAnswer>) : null))
        // Annulée, ou pas de réseau : les groupes, eux, sont là.
        .catch(() => null)
      if (!data || signal.aborted) return
      setMemberResults(data.members)
      setEventResults(data.events)
      setMvResults(data.mvs)
      setOpen(true)
    }, 250)
  }

  function submit() {
    if (!q.trim()) return
    close()
    router.push(`/search?q=${encodeURIComponent(q.trim())}`)
  }

  const resultCount =
    groupResults.length + memberResults.length + eventResults.length + mvResults.length
  const hasResults = resultCount > 0

  return (
    <div ref={rootRef} className="relative w-full">
      {/* Un vrai formulaire : en japonais et en coréen, Entrée valide d'abord le mot en cours, et
          seul le navigateur sait distinguer les deux. Il cherche aussi avant que la page réponde. */}
      <form
        action="/search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
        className="bg-secondary focus-within:border-primary/50 focus-within:ring-primary/15 flex h-[33px] items-center gap-2 rounded-md border px-3 transition-shadow focus-within:ring-2"
      >
        <SearchIcon className="text-muted-foreground size-3.5 shrink-0" aria-hidden />
        <input
          type="search"
          name="q"
          value={q}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false)
            // ↓ entre dans les résultats (navigation clavier, audit UX 2026-07-04).
            if (e.key === 'ArrowDown' && open) {
              e.preventDefault()
              rootRef.current?.querySelector<HTMLElement>('[data-search-result]')?.focus()
            }
          }}
          onFocus={() => {
            void loadGroups() // préchauffe la liste dès le focus
            if (hasResults) setOpen(true)
          }}
          placeholder={t('Groups, MVs, events…')}
          aria-label={t('Search')}
          // Pattern combobox WAI-ARIA : sans ces attributs un lecteur d'écran
          // n'apprend jamais qu'un popup de résultats s'est ouvert (4.1.2).
          role="combobox"
          aria-expanded={open}
          aria-controls="header-search-listbox"
          aria-autocomplete="list"
          className="placeholder:text-faint w-full bg-transparent text-base outline-none md:text-xs [&::-webkit-search-cancel-button]:hidden"
        />
      </form>

      {/* Annonce du nombre de résultats (4.1.3) — la mise à jour async du
          dropdown est silencieuse pour un lecteur d'écran sans live region. */}
      <div aria-live="polite" className="sr-only">
        {open &&
          (hasResults
            ? t('{n} results available', { n: resultCount })
            : q.trim().length >= 2
              ? t('No results')
              : '')}
      </div>

      {open && (
        <div
          id="header-search-listbox"
          role="listbox"
          aria-label={t('Search results')}
          // tabIndex -1 : focusable programmatiquement (exigence du rôle) ;
          // le focus réel circule sur les options (roving focus).
          tabIndex={-1}
          className="bg-card absolute top-full left-0 z-50 mt-1.5 w-full overflow-hidden rounded-lg border shadow-lg"
          onKeyDown={(e) => {
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Escape') return
            e.preventDefault()
            if (e.key === 'Escape') {
              setOpen(false)
              rootRef.current?.querySelector('input')?.focus()
              return
            }
            const items = [
              ...(rootRef.current?.querySelectorAll<HTMLElement>('[data-search-result]') ?? []),
            ]
            const idx = items.indexOf(document.activeElement as HTMLElement)
            const next = e.key === 'ArrowDown' ? idx + 1 : idx - 1
            if (next < 0) rootRef.current?.querySelector('input')?.focus()
            else items[Math.min(next, items.length - 1)]?.focus()
          }}
        >
          {!hasResults ? (
            <p className="text-muted-foreground px-3 py-3 text-xs">
              {t('No results for “{query}”', { query: q.trim() })}
            </p>
          ) : (
            <>
              {groupResults.map((g) => (
                <Link
                  key={g.slug}
                  href={instantGroupHref(g) as Route}
                  data-search-result
                  role="option"
                  aria-selected={false}
                  onClick={closeAndReset}
                  className="hover:bg-secondary/60 flex items-center gap-2.5 px-3 py-2 transition-colors"
                >
                  {g.image ? (
                    <Image
                      src={faceCrop(g.image, 48, 48)}
                      alt=""
                      width={24}
                      height={24}
                      unoptimized
                      className="size-6 shrink-0 rounded-sm object-cover"
                      aria-hidden
                    />
                  ) : (
                    <span
                      className="bg-hover text-muted-foreground flex size-6 shrink-0 items-center justify-center rounded-sm text-[11px] font-bold"
                      aria-hidden
                    >
                      {g.name[0]}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold">{g.name}</span>
                  <span className="label-data-inline text-faint text-[11px]">
                    {g.isSolo ? t('Solo') : t('Group')}
                  </span>
                </Link>
              ))}
              {/* Dédup solistes : le segment groupes affiche déjà l'artiste
                  canonique — ne pas répéter la même personne en « Artist ». */}
              {memberResults
                .filter((m) => !m.slug || !groupResults.some((g) => g.artistSlug === m.slug))
                .map((m, i) => (
                  <Link
                    key={m.slug ?? `mbr-${i}`}
                    href={m.slug ? `/artists/${m.slug}` : '/search'}
                    data-search-result
                    role="option"
                    aria-selected={false}
                    onClick={closeAndReset}
                    className="hover:bg-secondary/60 flex items-center gap-2.5 px-3 py-2 transition-colors"
                  >
                    {m.photo ? (
                      <Image
                        src={faceCrop(m.photo, 48, 48)}
                        alt=""
                        width={24}
                        height={24}
                        unoptimized
                        className="size-6 shrink-0 rounded-full object-cover"
                        aria-hidden
                      />
                    ) : (
                      <span
                        className="bg-hover text-muted-foreground flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                        aria-hidden
                      >
                        {m.name[0]}
                      </span>
                    )}
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold">
                      {m.name}
                      {m.group && <span className="text-faint font-normal"> · {m.group}</span>}
                    </span>
                    <span className="label-data-inline text-faint text-[11px]">{t('Artist')}</span>
                  </Link>
                ))}
              {eventResults.map((event) => (
                <EventResult key={event.id} event={event} onPick={closeAndReset} />
              ))}
              {mvResults.map((m, i) => (
                <Link
                  key={m.slug ?? i}
                  href={m.slug ? `/mv/${m.slug}` : '/mvs'}
                  data-search-result
                  role="option"
                  aria-selected={false}
                  onClick={closeAndReset}
                  className="hover:bg-secondary/60 flex items-center gap-2.5 border-t px-3 py-2 transition-colors"
                >
                  {m.videoId ? (
                    <Image
                      src={`https://i.ytimg.com/vi/${m.videoId}/default.jpg`}
                      alt=""
                      width={36}
                      height={20}
                      unoptimized
                      className="h-5 w-9 shrink-0 rounded-[4px] object-cover"
                      aria-hidden
                    />
                  ) : (
                    <span className="bg-muted h-5 w-9 shrink-0 rounded-[4px]" aria-hidden />
                  )}
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold">
                    {displaySongTitle(m.title, m.group)}
                    <span className="text-faint font-normal"> · {m.artist}</span>
                  </span>
                  <span className="label-data-inline text-faint text-[11px]">{t('MV')}</span>
                </Link>
              ))}
              <button
                type="button"
                data-search-result
                role="option"
                aria-selected={false}
                onClick={submit}
                className="label-data-inline text-primary hover:bg-secondary/60 w-full border-t px-3 py-2 text-left text-xs transition-colors"
              >
                {t('All results for “{query}” →', { query: q.trim() })}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

/** Une sortie, un concert ou un passage : « Unknown Person · IU », et son jour. */
function EventResult({ event, onPick }: { event: UpcomingEvent; onPick: () => void }) {
  const t = useT()
  const zone = eventZone(event, Intl.DateTimeFormat().resolvedOptions().timeZone)
  const isThisYear = event.start_at.startsWith(new Date().toISOString().slice(0, 4))
  return (
    <Link
      href={eventHref(event) as Route}
      data-search-result
      role="option"
      aria-selected={false}
      onClick={onPick}
      className="hover:bg-secondary/60 flex items-center gap-2.5 border-t px-3 py-2 transition-colors"
    >
      <span className="min-w-0 flex-1 truncate text-xs font-semibold">
        {displayEventTitle(event.title, event.groups.name, event.episode_number, event.type)}
        <span className="text-faint font-normal"> · {artistOf(event)}</span>
      </span>
      <span className="label-data-inline tabular text-faint text-[11px]">
        {isThisYear
          ? shortDate(event.start_at, t.locale, zone)
          : dayMonthYear(event.start_at, t.locale, zone)}
      </span>
    </Link>
  )
}
