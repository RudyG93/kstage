'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { SearchIcon } from 'lucide-react'
import { faceCrop } from '@/lib/images/cloudinary'
import { displaySongTitle } from '@/lib/events/title'

type Group = {
  slug: string
  name: string
  image: string | null
  isSolo: boolean
  /** Slug /artists/ du membre canonique quand le « groupe » est un soliste. */
  artistSlug: string | null
  /** Alias déjà normalisés côté serveur (hangul, « ZB1 », ancien nom). */
  aliases: string[]
}
type Mv = { slug: string | null; title: string; group: string | null; videoId: string | null }
type Member = { slug: string | null; name: string; group: string | null; photo: string | null }

// `[^a-z0-9]` réduisait « 방탄소년단 » ou « 에스파 » à la chaîne vide : une saisie
// en hangul ne pouvait RIEN matcher. On garde toutes les lettres et tous les
// chiffres, quel que soit l'alphabet — même règle que `normalize()` côté
// serveur, dont les alias envoyés par /api/search/groups sortent déjà.
const normLite = (s: string) =>
  s
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}+/gu, '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}]+/gu, '')

/**
 * Recherche live du header (desktop). Segment GROUPES filtré 100 % côté client
 * (liste servie une fois par /api/search/groups, ~150 entrées) → résultats
 * instantanés sans round-trip ; le cold start du lambda ne se ressent plus sur
 * les recherches de groupe (« aespa »). Segment MVs = /api/search/quick
 * (debounce 250 ms, non embarquable). Enter = page /search?q=.
 */
export function HeaderSearch() {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [groupResults, setGroupResults] = useState<Group[]>([])
  const [mvResults, setMvResults] = useState<Mv[]>([])
  const [memberResults, setMemberResults] = useState<Member[]>([])
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(null)
  const abortRef = useRef<AbortController | null>(null)
  const groupsRef = useRef<Group[] | null>(null)

  function closeAndReset() {
    setOpen(false)
    setQ('')
  }

  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [])

  // Charge la liste des groupes UNE fois (cache CDN 1h). Idempotent.
  async function ensureGroups() {
    if (groupsRef.current) return
    try {
      const res = await fetch('/api/search/groups')
      if (!res.ok) return
      groupsRef.current = ((await res.json()) as { groups: Group[] }).groups
    } catch {
      // réseau — le segment groupes reste vide, les MVs répondent quand même
    }
  }

  // Filtre local des groupes (pré-triés par notoriété → l'ordre est conservé).
  function filterGroups(needle: string): Group[] {
    const groups = groupsRef.current
    const n = normLite(needle)
    if (!groups || !n) return []
    const target = n === 'gidle' ? 'idle' : n // alias (G)I-DLE, cf. queries.ts
    return groups
      .filter(
        (g) =>
          normLite(g.name).includes(n) ||
          normLite(g.name).includes(target) ||
          normLite(g.slug).includes(target) ||
          // Alias en containment seulement — jamais d'approximation : plusieurs
          // sont des romanisations bruitées qui matcheraient tout.
          g.aliases.some((a) => a.includes(n)),
      )
      .slice(0, 5)
  }

  function onChange(next: string) {
    setQ(next)
    if (timer.current) clearTimeout(timer.current)
    const needle = next.trim()
    if (needle.length < 2) {
      setGroupResults([])
      setMemberResults([])
      setMvResults([])
      setOpen(false)
      return
    }
    // Groupes : filtre LOCAL instantané (charge la liste au 1er besoin).
    void ensureGroups().then(() => {
      setGroupResults(filterGroups(needle))
      setOpen(true)
    })
    // MVs : fetch serveur débouncé.
    timer.current = setTimeout(async () => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      try {
        const res = await fetch(`/api/search/quick?q=${encodeURIComponent(needle)}`, {
          signal: controller.signal,
        })
        if (!res.ok) return
        const data = (await res.json()) as { members: Member[]; mvs: Mv[] }
        setMemberResults(data.members)
        setMvResults(data.mvs)
        setOpen(true)
      } catch {
        // requête annulée/réseau — silencieux
      }
    }, 250)
  }

  function submit() {
    if (!q.trim()) return
    setOpen(false)
    router.push(`/search?q=${encodeURIComponent(q.trim())}`)
  }

  const hasResults = groupResults.length > 0 || memberResults.length > 0 || mvResults.length > 0

  return (
    <div ref={rootRef} className="relative w-full">
      <div className="bg-secondary focus-within:border-primary/50 focus-within:ring-primary/15 flex h-[33px] items-center gap-2 rounded-md border px-3 transition-shadow focus-within:ring-2">
        <SearchIcon className="text-muted-foreground size-3.5 shrink-0" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit()
            if (e.key === 'Escape') setOpen(false)
            // ↓ entre dans les résultats (navigation clavier, audit UX 2026-07-04).
            if (e.key === 'ArrowDown' && open) {
              e.preventDefault()
              rootRef.current?.querySelector<HTMLElement>('[data-search-result]')?.focus()
            }
          }}
          onFocus={() => {
            void ensureGroups() // préchauffe la liste dès le focus
            if (hasResults) setOpen(true)
          }}
          placeholder="Groups, MVs, events…"
          aria-label="Search"
          // Pattern combobox WAI-ARIA : sans ces attributs un lecteur d'écran
          // n'apprend jamais qu'un popup de résultats s'est ouvert (4.1.2).
          role="combobox"
          aria-expanded={open}
          aria-controls="header-search-listbox"
          aria-autocomplete="list"
          className="placeholder:text-faint w-full bg-transparent text-base outline-none md:text-xs [&::-webkit-search-cancel-button]:hidden"
        />
      </div>

      {/* Annonce du nombre de résultats (4.1.3) — la mise à jour async du
          dropdown est silencieuse pour un lecteur d'écran sans live region. */}
      <div aria-live="polite" className="sr-only">
        {open &&
          (hasResults
            ? `${groupResults.length + memberResults.length + mvResults.length} results available`
            : q.trim().length >= 2
              ? 'No results'
              : '')}
      </div>

      {open && (
        <div
          id="header-search-listbox"
          role="listbox"
          aria-label="Search results"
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
            <p className="text-muted-foreground px-3 py-3 text-xs">No results for “{q.trim()}”.</p>
          ) : (
            <>
              {groupResults.map((g) => (
                <Link
                  key={g.slug}
                  href={g.artistSlug ? `/artists/${g.artistSlug}` : `/groups/${g.slug}`}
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
                    {g.isSolo ? 'Solo' : 'Group'}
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
                    <span className="label-data-inline text-faint text-[11px]">Artist</span>
                  </Link>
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
                  <span className="min-w-0 flex-1 truncate text-xs">
                    {displaySongTitle(m.title, m.group ?? undefined)}
                  </span>
                  <span className="label-data-inline text-faint text-[11px]">MV</span>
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
                All results for “{q.trim()}” →
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
