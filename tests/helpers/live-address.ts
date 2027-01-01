import { useSyncExternalStore } from 'react'

// Comme dans Next : `useSearchParams` suit ce que `history.replaceState` écrit.
const readers = new Set<() => void>()
const write = window.history.replaceState.bind(window.history)
window.history.replaceState = (...args) => {
  write(...args)
  for (const reader of readers) reader()
}

const useLocation = (part: 'pathname' | 'search') =>
  useSyncExternalStore(
    (reader) => {
      readers.add(reader)
      return () => readers.delete(reader)
    },
    () => window.location[part],
  )

export const usePathname = () => useLocation('pathname')
export const useSearchParams = () => new URLSearchParams(useLocation('search'))

const go = (address: string) => window.history.replaceState(null, '', address)
export const useRouter = () => ({ push: go, replace: go })
