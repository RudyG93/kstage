// Lecture des chiffres de /admin/stats. Pattern
// monitoring/queries.ts : requireAdmin puis service role (product_events,
// event_notifications et digest_log sont deny-all RLS). Agrégé en TS sur des
// fenêtres bornées, plutôt que par des RPC SQL.

import { createClient } from '@/lib/supabase/server'
import { isAdmin } from '@/lib/auth/admin'
import type { ProductEvent } from './events'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { createServiceClient } from '@/lib/supabase/service'

async function requireAdmin(): Promise<boolean> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return !!user && isAdmin(user.email)
}

// Le parcours, dans l'ordre : les étapes lisibles, pas les 17 événements suivis.
const FUNNEL_STEPS: readonly { event: ProductEvent; label: string }[] = [
  { event: 'landing_cta_clicked', label: 'Clic sur « S’inscrire » à l’accueil' },
  { event: 'signup_started', label: 'Inscription commencée' },
  { event: 'signup_completed', label: 'Inscription terminée' },
  { event: 'onboarding_started', label: 'Choix des groupes ouvert' },
  { event: 'first_group_followed', label: 'Premier groupe suivi' },
  { event: 'three_groups_followed', label: 'Trois groupes suivis' },
  { event: 'personal_calendar_ready', label: 'Calendrier prêt' },
  { event: 'push_prompt_shown', label: 'Notifications proposées' },
  { event: 'push_permission_granted', label: 'Notifications acceptées' },
  { event: 'calendar_opened', label: 'Calendrier ouvert' },
]

export type ActivationStats = {
  funnel: { event: string; label: string; last7: number; last30: number }[]
  emptySearches: { q: string; at: string }[]
  /** Envois de notifs 7 j — lus des tables d'envoi existantes (pas de copie
   * dans product_events : une seule source de vérité). */
  notifSent: { kind: string; count: number }[]
}

export async function getActivationStats(): Promise<ActivationStats | null> {
  if (!(await requireAdmin())) return null
  const svc = createServiceClient()
  const now = Date.now()
  const since7 = new Date(now - 7 * 86_400_000).toISOString()
  const since30 = new Date(now - 30 * 86_400_000).toISOString()

  const [events, searchRes, notifications, digestRes] = await Promise.all([
    fetchAllRows((from, to) =>
      svc
        .from('product_events')
        .select('event, created_at')
        .gte('created_at', since30)
        .order('id')
        .range(from, to),
    ),
    svc
      .from('product_events')
      .select('props, created_at')
      .eq('event', 'search_no_results')
      .order('created_at', { ascending: false })
      .limit(20),
    fetchAllRows((from, to) =>
      svc
        .from('event_notifications')
        .select('kind, sent_at')
        .gte('sent_at', since7)
        .order('id')
        .range(from, to),
    ),
    svc.from('digest_log').select('id', { count: 'exact', head: true }).gte('sent_at', since7),
  ])

  const counts7 = new Map<string, number>()
  const counts30 = new Map<string, number>()
  for (const row of events) {
    counts30.set(row.event, (counts30.get(row.event) ?? 0) + 1)
    if (row.created_at >= since7) counts7.set(row.event, (counts7.get(row.event) ?? 0) + 1)
  }
  const funnel = FUNNEL_STEPS.map(({ event, label }) => ({
    event,
    label,
    last7: counts7.get(event) ?? 0,
    last30: counts30.get(event) ?? 0,
  }))

  const emptySearches = (searchRes.data ?? []).map((row) => {
    const props = (row.props ?? {}) as Record<string, unknown>
    return {
      q: typeof props.q === 'string' ? props.q : '',
      at: row.created_at,
    }
  })

  const notifCounts = new Map<string, number>()
  for (const row of notifications) {
    notifCounts.set(row.kind, (notifCounts.get(row.kind) ?? 0) + 1)
  }
  const notifSent = [...notifCounts.entries()].map(([kind, count]) => ({ kind, count }))
  if ((digestRes.count ?? 0) > 0) notifSent.push({ kind: 'digest', count: digestRes.count ?? 0 })

  return { funnel, emptySearches, notifSent }
}

// ── KPI dashboard (/admin/stats, demande Rudy 2026-08-19) ─────────────────────
// Croissance / engagement / usage / catalogue — les chiffres qu'on regarde
// chaque semaine, pas les 17 events bruts. Mêmes conventions : requireAdmin,
// service role, agrégation TS bornée, fenêtres 7 j / 30 j.

export type KpiStats = {
  users: { total: number; last7: number; last30: number }
  engagement: {
    followsTotal: number
    usersWithFollow: number
    pushSubscriptions: number
    pushUsers: number
    digestsSent7: number
  }
  usage: { wau: number; mau: number }
  catalog: {
    groups: number
    groupsWithUpcoming: number
    upcomingEvents: number
    visibleMvs: number
    members: number
  }
}

export async function getKpiStats(): Promise<KpiStats | null> {
  if (!(await requireAdmin())) return null
  const admin = createServiceClient()
  const nowIso = new Date().toISOString()
  const since = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
  const head = { count: 'exact' as const, head: true }

  const [
    usersTotal,
    users7,
    users30,
    followsTotal,
    followRows,
    pushRows,
    digest7,
    activeRows,
    groupsTotal,
    upcomingRows,
    mvsTotal,
    membersTotal,
  ] = await Promise.all([
    admin.from('profiles').select('id', head),
    admin.from('profiles').select('id', head).gte('created_at', since(7)),
    admin.from('profiles').select('id', head).gte('created_at', since(30)),
    admin.from('user_follows').select('user_id', head),
    fetchAllRows((from, to) =>
      admin
        .from('user_follows')
        .select('user_id')
        .order('user_id')
        .order('group_id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      admin.from('push_subscriptions').select('user_id').order('id').range(from, to),
    ),
    admin.from('digest_log').select('user_id', head).gte('day_key', since(7).slice(0, 10)),
    fetchAllRows((from, to) =>
      admin
        .from('product_events')
        .select('user_id, created_at')
        .gte('created_at', since(30))
        .not('user_id', 'is', null)
        .order('id')
        .range(from, to),
    ),
    admin.from('groups').select('id', head).is('part_of', null),
    fetchAllRows((from, to) =>
      admin
        .from('events')
        .select('group_id')
        .eq('hidden', false)
        .gte('start_at', nowIso)
        .order('id')
        .range(from, to),
    ),
    admin.from('events').select('id', head).eq('type', 'mv').eq('hidden', false),
    admin.from('members').select('id', head).is('canonical_id', null),
  ])

  const cutoff7 = since(7)
  const wau = new Set<string>()
  const mau = new Set<string>()
  for (const r of activeRows) {
    if (!r.user_id) continue
    mau.add(r.user_id)
    if (r.created_at >= cutoff7) wau.add(r.user_id)
  }

  return {
    users: {
      total: usersTotal.count ?? 0,
      last7: users7.count ?? 0,
      last30: users30.count ?? 0,
    },
    engagement: {
      followsTotal: followsTotal.count ?? 0,
      usersWithFollow: new Set(followRows.map((r) => r.user_id)).size,
      pushSubscriptions: pushRows.length,
      pushUsers: new Set(pushRows.map((r) => r.user_id)).size,
      digestsSent7: digest7.count ?? 0,
    },
    usage: { wau: wau.size, mau: mau.size },
    catalog: {
      groups: groupsTotal.count ?? 0,
      groupsWithUpcoming: new Set(upcomingRows.map((r) => r.group_id).filter(Boolean)).size,
      upcomingEvents: upcomingRows.length,
      visibleMvs: mvsTotal.count ?? 0,
      members: membersTotal.count ?? 0,
    },
  }
}
