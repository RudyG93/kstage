'use client'

import Link from '@/components/ui/link'
import { usePathname } from 'next/navigation'
import type { ComponentProps } from 'react'
import { withNext } from '@/lib/auth/next-path'

/** Lien vers la connexion ou l'inscription qui ramène ensuite à la page actuelle. */
export function AuthLink({
  href,
  ...props
}: Omit<ComponentProps<typeof Link>, 'href'> & { href: '/login' | '/signup' }) {
  return <Link href={withNext(href, usePathname())} {...props} />
}
