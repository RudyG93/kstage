'use client'

import { useEffect, useState } from 'react'
import { loadGroups } from './instant-groups'

type Aliases = ReadonlyMap<string, readonly string[]>
const NONE: Aliases = new Map()

/**
 * Les autres noms de chaque artiste (« 방탄소년단 », « ZB1 »), par slug. Demandés à la première
 * lettre tapée : ils n'alourdissent aucune page, et le nom affiché suffit en attendant.
 */
export function useAliases(isSearching: boolean): Aliases {
  const [aliases, setAliases] = useState(NONE)
  useEffect(() => {
    if (!isSearching) return
    let isGone = false
    void loadGroups().then((groups) => {
      if (!isGone) setAliases(new Map(groups.map(({ slug, aliases }) => [slug, aliases])))
    })
    return () => {
      isGone = true
    }
  }, [isSearching])
  return aliases
}
