import { NextResponse } from 'next/server'
import { isMainOrNonMv } from '@/lib/events/queries'
import { isAuthorizedCron } from '@/lib/cron/auth'
import webpush from 'web-push'
import {
  buildComebackNotifications,
  JUST_OUT_MS,
  type ComebackEvent,
} from '@/lib/notifications/comebacks'
import { loadReaders } from '@/lib/notifications/load'
import { sendPush } from '@/lib/notifications/send'
import { eventHref } from '@/lib/events/href'
import { artistOf } from '@/lib/events/listen'
import { displayEventTitle } from '@/lib/events/title'
import { logScrapeRun } from '@/lib/scrapers/scrape-log'
import { createServiceClient } from '@/lib/supabase/service'

// Push datés par comeback : « J-1 / jour J » pour les groupes suivis
// (le kind `announced` a été coupé — budget notifs). Le cron déclenche
// en GET + en-tête Authorization: Bearer ${CRON_SECRET}.
// Idempotent via la table event_notifications (cf. buildComebackNotifications).

const DAY_MS = 24 * 60 * 60 * 1000

export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const publicKey = process.env.VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  const subject = process.env.VAPID_SUBJECT
  if (!publicKey || !privateKey || !subject) {
    return NextResponse.json({ error: 'VAPID env not set' }, { status: 500 })
  }
  webpush.setVapidDetails(subject, publicKey, privateKey)

  const supabase = createServiceClient()

  const now = new Date()
  const EVENT_FIELDS =
    'id, group_id, slug, type, title, singers, start_at, status, source_url, groups!inner(name, slug, artist_slug, confidence, image_url, image_landscape, banner_url), sources(type)'

  // Ce qui vient de sortir, et ce qui sort d'ici demain chez n'importe qui : la
  // fenêtre couvre tous les fuseaux (UTC-12 → UTC+14), le tri est au builder.
  const [readers, upcomingRes] = await Promise.all([
    loadReaders(supabase),
    supabase
      .from('events')
      .select(EVENT_FIELDS)
      .in('type', ['mv', 'release'])
      .or(isMainOrNonMv)
      .neq('status', 'cancelled')
      .eq('hidden', false)
      .gte('start_at', new Date(now.getTime() - JUST_OUT_MS).toISOString())
      .lt('start_at', new Date(now.getTime() + 3 * DAY_MS).toISOString()),
  ])
  if (upcomingRes.error) {
    return NextResponse.json({ error: upcomingRes.error.message }, { status: 500 })
  }

  // Mapping vers ComebackEvent (url + titre nettoyés ici pour garder le
  // builder pur). Défense en profondeur : les events de groupes `candidate`
  // sont écartés dès ici (le builder ré-applique le gate — passesConfidenceGate).
  const events: ComebackEvent[] = (upcomingRes.data ?? [])
    .filter((e) => e.groups?.confidence !== 'candidate')
    .map((e) => ({
      id: e.id,
      groupId: e.group_id,
      groupName: artistOf(e),
      title: displayEventTitle(e.title, e.groups?.name, null, e.type),
      type: e.type,
      startAt: e.start_at,
      status: e.status,
      confidence: e.groups?.confidence ?? null,
      sourceType: e.sources?.type ?? null,
      url: eventHref(e),
      // Visuels par artiste (audit notifs 2026-08-20) : photo carrée →
      // icône, paysage/bannière → grande image. URLs déjà absolues en DB.
      iconUrl: e.groups?.image_url ?? null,
      imageUrl: e.groups?.image_landscape ?? e.groups?.banner_url ?? null,
    }))

  // Triggers déjà envoyés pour ces events (idempotence).
  const eventIds = events.map((e) => e.id)
  const sentRes = eventIds.length
    ? await supabase
        .from('event_notifications')
        .select('user_id, event_id, kind')
        .in('event_id', eventIds)
    : { data: [], error: null }
  if (sentRes.error) return NextResponse.json({ error: sentRes.error.message }, { status: 500 })
  const alreadySent = new Set(
    (sentRes.data ?? []).map((r) => `${r.user_id}:${r.event_id}:${r.kind}`),
  )

  const messages = buildComebackNotifications(
    readers.subscriptions,
    readers.follows,
    events,
    alreadySent,
    now,
    readers.disabledTypes,
    readers.timeZones,
    readers.locales,
  )

  let sent = 0
  let removed = 0
  let failed = 0
  for (const { subscription, payload, record } of messages) {
    // La marque d'idempotence se pose AVANT l'envoi. Posée après, son échec
    // passait inaperçu (l'`error` n'était jamais lu) et le MÊME push J-1
    // repartait à chaque run : l'unique ne protège que d'un insert qui
    // aboutit. Un conflit ici = un autre run vient de traiter ce trigger.
    const marque = { user_id: record.userId, event_id: record.eventId, kind: record.kind }
    const { error: markErr } = await supabase.from('event_notifications').insert(marque)
    if (markErr) {
      // 23505 = déjà marqué par un run concurrent : ce n'est pas un échec.
      if (markErr.code !== '23505') failed += 1
      continue
    }

    const res = await sendPush(supabase, subscription, payload)
    if (res === 'sent') {
      sent += 1
      continue
    }
    // Envoi raté : on retire la marque pour que le prochain run retente.
    // « removed » (endpoint mort) n'est pas un échec — la souscription vient
    // d'être purgée, il n'y a rien à retenter.
    await supabase
      .from('event_notifications')
      .delete()
      .eq('user_id', marque.user_id)
      .eq('event_id', marque.event_id)
      .eq('kind', marque.kind)
    if (res === 'removed') removed += 1
    else failed += 1
  }

  // Observabilité : le run alimente scrape_log comme les scrapers —
  // c'est ce que lira le cron monitor. `error` = tout a échoué → 500 → run
  // GitHub Actions rouge → email natif.
  const status =
    messages.length > 0 && sent === 0 && failed > 0 ? 'error' : failed > 0 ? 'partial' : 'ok'
  await logScrapeRun(supabase, {
    source: 'notify_comebacks',
    status,
    startedAt: now.toISOString(),
    errorMsg: failed > 0 ? `${failed} push failed` : undefined,
    details: { candidates: messages.length, sent, removed, failed },
  })

  if (status === 'error') {
    return NextResponse.json(
      { ok: false, candidates: messages.length, sent, removed, failed },
      { status: 500 },
    )
  }
  return NextResponse.json({ ok: true, candidates: messages.length, sent, removed, failed })
}
