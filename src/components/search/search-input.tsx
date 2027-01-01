'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import type { Route } from 'next'
import Image from 'next/image'
import Link from '@/components/ui/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { SearchIcon, XIcon } from 'lucide-react'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { faceCrop } from '@/lib/images/cloudinary'
import { hideKeyboard } from './hide-keyboard'
import { filterGroups, instantGroupHref, loadGroups, type InstantGroup } from './instant-groups'
import { useT } from '#i18n'

/**
 * Champ de recherche de la page /search. Les groupes répondent à chaque lettre,
 * depuis le navigateur ; le serveur suit avec les artistes, les MVs et les events.
 *
 * `data-search` prévient la page (`peer/search`) : ses résultats, ceux de la
 * saisie précédente, s'effacent devant les groupes ou s'estompent.
 */
export function SearchInput() {
  const t = useT()
  const router = useRouter()
  const searchParams = useSearchParams()
  const answered = searchParams.get('q') ?? ''
  const [value, setValue] = useState(answered)
  // Les recherches d'ici dont la réponse n'est pas encore arrivée. Une adresse qui n'en vient pas
  // (recherche de l'en-tête, bouton Recherche, retour) décide de ce que dit le champ.
  const [sent, setSent] = useState<readonly string[]>([])
  const [shown, setShown] = useState(answered)
  if (shown !== answered) {
    const own = sent.lastIndexOf(answered)
    setShown(answered)
    setSent(own < 0 ? [] : sent.slice(own + 1))
    if (own < 0) setValue(answered)
  }
  const [groups, setGroups] = useState<InstantGroup[]>([])
  const [, startTransition] = useTransition()
  const inputRef = useRef<HTMLInputElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(null)

  useEffect(() => {
    // Seulement pour taper : au retour d'un résultat, le clavier s'ouvrait et la page remontait.
    const input = inputRef.current
    if (input && !input.value) input.focus()
    void loadGroups().then(setGroups)
  }, [])

  // La recherche qui attendait la fin de la frappe ramenait ici qui venait d'ouvrir un résultat.
  useEffect(() => {
    const forget = () => clearTimeout(timer.current ?? undefined)
    const onClick = ({ target }: MouseEvent) => {
      if (target instanceof Element && target.closest('a')) forget()
    }
    document.addEventListener('click', onClick)
    return () => {
      forget()
      document.removeEventListener('click', onClick)
    }
  }, [])

  function commit(next: string) {
    const params = new URLSearchParams(searchParams.toString())
    if (next.trim()) params.set('q', next.trim())
    else params.delete('q')
    const qs = params.toString()
    setSent([...sent, next.trim()])
    startTransition(() => {
      router.replace(qs ? `/search?${qs}` : '/search', { scroll: false })
    })
  }

  function onChange(next: string) {
    setValue(next)
    clearTimeout(timer.current ?? undefined)
    timer.current = setTimeout(() => commit(next), 250)
  }

  const typed = value.trim()
  const waiting = typed.length >= 2 && typed !== answered
  const matches = waiting ? filterGroups(groups, typed) : []

  return (
    <div
      className="peer/search space-y-3"
      data-search={matches.length > 0 ? 'instant' : waiting ? 'waiting' : undefined}
    >
      {/* Ring porté par focus-within (comme header-search), pas statique : un
          ring permanent rend le focus clavier invisible (WCAG 2.4.7). */}
      <form
        action="/search"
        onSubmit={(e) => {
          hideKeyboard(e)
          clearTimeout(timer.current ?? undefined)
          commit(value)
        }}
        className="focus-within:border-primary/50 focus-within:ring-primary/15 bg-secondary flex h-10 items-center gap-2 rounded-lg border px-3 transition-shadow focus-within:ring-2"
      >
        <SearchIcon className="text-muted-foreground size-4 shrink-0" aria-hidden />
        <input
          ref={inputRef}
          type="search"
          name="q"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={t('Groups, MVs, events…')}
          aria-label={t('Search')}
          className="placeholder:text-faint w-full bg-transparent text-base outline-none md:text-sm [&::-webkit-search-cancel-button]:hidden"
        />
        {value && (
          <button
            type="button"
            aria-label={t('Clear search')}
            onClick={() => {
              setValue('')
              clearTimeout(timer.current ?? undefined)
              commit('')
              inputRef.current?.focus()
            }}
            className="text-muted-foreground hover:text-foreground shrink-0 p-1"
          >
            <XIcon className="size-3.5" />
          </button>
        )}
      </form>

      {matches.length > 0 && (
        <Panel>
          <PanelHeader label={t('Groups')} />
          <div className="divide-y">
            {matches.map((g) => (
              <Link
                key={g.slug}
                href={instantGroupHref(g) as Route}
                className="hover:bg-secondary/60 flex min-h-[44px] items-center gap-2.5 px-3 py-1.5 transition-colors"
              >
                {g.image ? (
                  <Image
                    src={faceCrop(g.image, 64, 64)}
                    alt=""
                    width={32}
                    height={32}
                    unoptimized
                    className="size-8 shrink-0 rounded-[7px] object-cover"
                    aria-hidden
                  />
                ) : (
                  <span
                    className="bg-hover text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-[7px] text-xs font-bold"
                    aria-hidden
                  >
                    {g.name[0]}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold">{g.name}</span>
                  <span className="text-muted-foreground block truncate text-[11px]">
                    {g.isSolo ? t('Solo') : t('Group')}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </Panel>
      )}
    </div>
  )
}
