import { NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/cron/auth'
import webpush from 'web-push'
import {
  buildDigest,
  type DigestEdition,
  type DigestEvent,
  type DigestSubscription,
} from '@/lib/notifications/digest'
import { followsWithSoloists, loadSoloists } from '@/lib/follows/soloists'
import { sendPush } from '@/lib/notifications/send'
import { disabledTypesByUser } from '@/lib/notifications/prefs'
import { isValidTimeZone } from '@/lib/profiles/timezone'
import { artistOf } from '@/lib/events/listen'
import { displayEventTitle } from '@/lib/events/title'
import { fetchActiveMembersWithBirthday, generateAnniversaries } from '@/lib/events/anniversaries'
import { localDayKey } from '@/lib/events/date'
import { logScrapeRun } from '@/lib/scrapers/scrape-log'
import { createServiceClient } from '@/lib/supabase/service'

const DAILY_WINDOW_MS = 48 * 60 * 60 * 1000
const WEEKLY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

// Vercel Cron déclenche en GET et ajoute automatiquement l'en-tête
// `Authorization: Bearer ${CRON_SECRET}` quand la var d'env existe.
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

  // Édition hebdo le lundi (« Your k-pop week », fenêtre 7 j) : elle REMPLACE
  // la quotidienne ce jour-là — même cron, contrainte Vercel Hobby 1×/jour.
  // `?edition=weekly` permet le déclenchement manuel hors lundi (test).
  const now = new Date()
  const forced = new URL(req.url).searchParams.get('edition')
  const edition: DigestEdition =
    forced === 'weekly' || (forced === null && now.getUTCDay() === 1) ? 'weekly' : 'daily'
  const until = new Date(
    now.getTime() + (edition === 'weekly' ? WEEKLY_WINDOW_MS : DAILY_WINDOW_MS),
  )

  // Idempotence : une ligne digest_log par (user, jour UTC, édition)
  // servi — un re-run du cron ne renvoie pas le digest aux users déjà servis.
  const dayKey = now.toISOString().slice(0, 10)

  const [subsRes, followsRes, prefsRes, eventsRes, sentRes, profilesRes, soloists] =
    await Promise.all([
      supabase.from('push_subscriptions').select('user_id, endpoint, p256dh, auth'),
      supabase.from('user_follows').select('user_id, group_id'),
      supabase
        .from('user_notification_settings')
        .select('user_id, event_type')
        .eq('enabled', false)
        .eq('channel', 'push'),
      supabase
        .from('events')
        .select(
          'group_id, title, singers, start_at, type, status, groups!inner(name, artist_slug, confidence), sources(type)',
        )
        .gte('start_at', now.toISOString())
        .lt('start_at', until.toISOString())
        .neq('status', 'cancelled')
        // Une date à l'autre bout du monde ne mérite pas une notification.
        .neq('type', 'concert')
        .eq('hidden', false),
      supabase.from('digest_log').select('user_id').eq('day_key', dayKey).eq('edition', edition),
      supabase
        .from('profiles')
        .select('id, timezone, locale')
        .or('timezone.not.is.null,locale.not.is.null'),
      loadSoloists(supabase),
    ])

  const err =
    subsRes.error ??
    followsRes.error ??
    prefsRes.error ??
    eventsRes.error ??
    sentRes.error ??
    profilesRes.error
  if (err) return NextResponse.json({ error: err.message }, { status: 500 })
  const alreadyServed = new Set((sentRes.data ?? []).map((r) => r.user_id))

  // Fuseau par abonné (même règle que notify-comebacks) : profiles.timezone
  // validé, sans réglage = KST — sert les étiquettes today/tomorrow du payload.
  const timeZones = new Map<string, string>()
  const locales = new Map<string, string>()
  for (const p of profilesRes.data ?? []) {
    if (isValidTimeZone(p.timezone)) timeZones.set(p.id, p.timezone)
    if (p.locale) locales.set(p.id, p.locale)
  }

  // Anniversaires des groupes suivis par ≥1 abonné : générés à la volée (jamais
  // en DB) — sans cette injection, le toggle « Birthdays & anniversaries » des
  // préférences filtrait un type qui n'arrivait jamais (« toggle mort » du
  // triage BACKLOG 2026-07-20 ; décision Rudy 2026-08-07 : tenir la promesse).
  // Fenêtre alignée sur l'édition, jours civils KST (référence produit) — les
  // étiquettes today/tomorrow par fuseau restent au builder.
  const followedGroupIds = [...new Set((followsRes.data ?? []).map((f) => f.group_id))]
  let annivEvents: DigestEvent[] = []
  if (followedGroupIds.length > 0) {
    // Membres via le lecteur partagé : ACTIFS et datés. Un digest est une
    // notification PUSH — annoncer l'anniversaire d'un membre parti (ou pire,
    // décédé) est le pire endroit où le faire.
    const [annivGroupsRes, annivMembers] = await Promise.all([
      supabase
        .from('groups')
        .select(
          'id, slug, artist_slug, name, color_hex, image_url, image_landscape, banner_url, debut_date, is_solo, confidence',
        )
        .in('id', followedGroupIds),
      fetchActiveMembersWithBirthday(supabase, followedGroupIds),
    ])
    const annivErr = annivGroupsRes.error
    if (annivErr) return NextResponse.json({ error: annivErr.message }, { status: 500 })
    const confidenceById = new Map((annivGroupsRes.data ?? []).map((g) => [g.id, g.confidence]))
    annivEvents = generateAnniversaries(annivGroupsRes.data ?? [], annivMembers, {
      todayKey: localDayKey(now.toISOString(), 'Asia/Seoul'),
      days: edition === 'weekly' ? 7 : 2,
    })
      // Défense en profondeur : même écart candidate que les events DB (le
      // builder ré-applique le gate via `confidence`).
      .filter((a) => confidenceById.get(a.group_id) !== 'candidate')
      .map((a): DigestEvent => ({
        groupId: a.group_id,
        // Titre annivTitle déjà propre (« Karina — 27 ») — pas de
        // displayEventTitle (il dédoublonne des préfixes de groupe absents ici).
        title: a.title,
        startAt: a.start_at,
        groupName: a.groups?.name,
        type: 'anniversary',
        status: 'confirmed',
        confidence: confidenceById.get(a.group_id) ?? null,
        sourceType: null,
      }))
  }

  const built = buildDigest(
    (subsRes.data ?? []).map((s): DigestSubscription => ({
      userId: s.user_id,
      endpoint: s.endpoint,
      p256dh: s.p256dh,
      auth: s.auth,
    })),
    followsWithSoloists(followsRes.data ?? [], soloists),
    // Défense en profondeur : candidate écarté dès la route (le builder
    // ré-applique le gate — passesConfidenceGate). Les anniversaires générés
    // rejoignent les events DB — buildDigest trie et filtre par type/prefs.
    [
      ...(eventsRes.data ?? [])
        .filter((e) => e.groups?.confidence !== 'candidate')
        .map((e): DigestEvent => ({
          groupId: e.group_id,
          // Titre nettoyé comme le flux comeback : le brut donnait
          // « fromis_9 — fromis_9 2nd Album – Glow ME (2026) » dans le body
          // (groupe dupliqué + année parasite, audit notifs 2026-07-17).
          title: displayEventTitle(e.title, e.groups?.name, null, e.type),
          startAt: e.start_at,
          groupName: artistOf(e),
          type: e.type,
          status: e.status,
          confidence: e.groups?.confidence ?? null,
          sourceType: e.sources?.type ?? null,
        })),
      ...annivEvents,
    ],
    edition,
    disabledTypesByUser(prefsRes.data ?? []),
    timeZones,
    now.toISOString(),
    locales,
  )
  // Filtrage idempotence dans la route (le builder reste pur).
  const messages = built.filter((m) => !alreadyServed.has(m.subscription.userId))
  const skipped = built.length - messages.length

  let sent = 0
  let removed = 0
  let failed = 0
  const servedUsers = new Set<string>()
  for (const { subscription, payload } of messages) {
    const res = await sendPush(supabase, subscription, payload)
    if (res === 'sent') {
      sent += 1
      servedUsers.add(subscription.userId)
    } else if (res === 'removed') removed += 1
    else failed += 1
  }

  // Une ligne par user servi (multi-device = 1 seule ligne) ; ignoreDuplicates
  // couvre la course inter-runs sur l'unique (user_id, day_key, edition).
  let logError: string | null = null
  if (servedUsers.size > 0) {
    // L'erreur n'est plus avalée : `digest_log` porte l'IDEMPOTENCE du digest.
    // Si l'écriture échoue en silence, le run suivant ré-envoie à tout le
    // monde — et personne ne le sait. La table était à 0 ligne le 2026-08-23
    // alors que cinq runs avaient rapporté `sent: 2`.
    const { error: logErr } = await supabase.from('digest_log').upsert(
      [...servedUsers].map((userId) => ({ user_id: userId, day_key: dayKey, edition })),
      { onConflict: 'user_id,day_key,edition', ignoreDuplicates: true },
    )
    if (logErr) {
      logError = logErr.message
      console.error('[send-digest] digest_log upsert failed', logErr)
    }
  }

  // Observabilité : alimente scrape_log pour le cron monitor.
  const status =
    messages.length > 0 && sent === 0 && failed > 0
      ? 'error'
      : failed > 0 || logError
        ? 'partial'
        : 'ok'
  await logScrapeRun(supabase, {
    source: 'send_digest',
    status,
    startedAt: now.toISOString(),
    errorMsg:
      [failed > 0 ? `${failed} push failed` : null, logError && `digest_log: ${logError}`]
        .filter(Boolean)
        .join(' · ') || undefined,
    details: { edition, candidates: messages.length, sent, removed, failed, skipped },
  })

  if (status === 'error') {
    return NextResponse.json(
      { ok: false, edition, candidates: messages.length, sent, removed, failed, skipped },
      { status: 500 },
    )
  }
  return NextResponse.json({
    ok: true,
    edition,
    candidates: messages.length,
    sent,
    removed,
    failed,
    skipped,
  })
}
