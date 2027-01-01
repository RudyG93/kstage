'use client'

import { usePathname } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import Link from '@/components/ui/link'
import { useT } from '#i18n'

const readable = (part: string) => {
  try {
    return decodeURIComponent(part)
  } catch {
    return part
  }
}

/**
 * « /groups/red-velvet » n'existe pas : c'est « redvelvet ». Ce que l'adresse voulait dire se
 * cherche, quand elle le dit avec des mots.
 */
export function SearchFromAddress() {
  const t = useT()
  const query = readable(usePathname().split('/').at(-1) ?? '')
    .replace(/[-_+.]+/g, ' ')
    .trim()
    .slice(0, 60)
  if (!/\p{L}{2}/u.test(query)) return null
  return (
    <Link href={`/search?q=${encodeURIComponent(query)}`} className={buttonVariants()}>
      {t('Search “{query}”', { query })}
    </Link>
  )
}
