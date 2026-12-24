import type { ReactNode } from 'react'
import { AdminNav } from '@/components/admin/admin-nav'
import { getTodoCount } from '@/lib/admin/todo-count'
import { requireAdminPage } from '@/lib/auth/require-admin'

/**
 * L'administration : quatre pages, en français, pour Rudy seul.
 * La garde est ici ET dans chaque page : un layout n'est pas une frontière à lui seul.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdminPage()
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-4 md:py-6">
      <AdminNav todo={await getTodoCount()} />
      {children}
    </div>
  )
}
