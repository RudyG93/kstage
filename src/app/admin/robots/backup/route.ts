import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { latestBackupUrl } from '@/lib/backup/store'
import { createServiceClient } from '@/lib/supabase/service'

/** Télécharge la dernière sauvegarde. Réservé à l'administration. */
export async function GET() {
  const gate = await requireAdmin()
  if ('error' in gate) return NextResponse.json({ error: gate.error }, { status: 403 })
  const url = await latestBackupUrl(createServiceClient())
  if (!url) return NextResponse.json({ error: 'Aucune sauvegarde.' }, { status: 404 })
  return NextResponse.redirect(url)
}
