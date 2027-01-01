// Service worker : les notifications, et l'appli installée quand il n'y a pas de réseau.

// ---------------------------------------------------------------------------
// Sans réseau
//
// Dans le métro, l'appli installée s'ouvrait sur la page d'erreur du navigateur. On garde
// l'accueil et le calendrier, avec les fichiers qu'ils chargent, et une page qui dit ce qui se
// passe pour tout le reste. En ligne, rien ne change : le réseau passe toujours d'abord.
// ---------------------------------------------------------------------------
const PAGES = 'kstage-pages'
const KEPT = ['/', '/calendar']
const NO_NETWORK = '/offline.html'
/** Quel compte, et quand. */
const NOTE = '/saved.json'
const FRESH_MS = 3 * 60 * 60 * 1000
/** La page ouverte finit d'abord de se charger. */
const SAVE_AFTER_MS = 4000
/** Un réseau trop faible pour répondre vaut une absence de réseau. */
const PATIENCE_MS = 8000

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

self.addEventListener('install', (event) => {
  self.skipWaiting()
  // Un échec ici ne doit pas priver de notifications.
  event.waitUntil(
    caches
      .open(PAGES)
      .then((cache) => cache.add(NO_NETWORK))
      .catch(() => {}),
  )
})

self.addEventListener('activate', (event) => {
  // La page se demande pendant que ce fichier démarre, et non après.
  const early = self.registration.navigationPreload?.enable()
  event.waitUntil(Promise.all([self.clients.claim(), early]))
})

/** Envoyé par l'appli installée à chaque ouverture : `viewer` change avec le compte. */
self.addEventListener('message', (event) => {
  if (event.data?.viewer) event.waitUntil(savePages(event.data.viewer))
})

async function savePages(viewer) {
  const cache = await caches.open(PAGES)
  const note = await cache.match(NOTE).then((found) => found?.json())
  // Un autre compte, ou plus de compte : ce qu'il y avait ici n'est plus à montrer.
  if (note && note.viewer !== viewer) await Promise.all(KEPT.map((path) => cache.delete(path)))
  else if (note && Date.now() - note.at < FRESH_MS) return
  await wait(SAVE_AFTER_MS)

  const at = Date.now()
  const needed = new Set([NO_NETWORK, NOTE, ...KEPT])
  for (const path of KEPT) {
    const response = await fetch(path)
    if (!response.ok || response.redirected) return
    const html = await response.text()
    for (const [file] of html.matchAll(/\/_next\/static\/[\w./~-]+\.(?:js|css|woff2)/g)) {
      if (!needed.has(file) && !(await cache.match(file))) await cache.add(file)
      needed.add(file)
    }
    const headers = new Headers({ 'content-type': 'text/html; charset=utf-8' })
    const policy = response.headers.get('content-security-policy')
    if (policy) headers.set('content-security-policy', policy)
    // `OfflineNote` lit cette date, et la dit.
    await cache.put(
      path,
      new Response(html.replace('<html', `<html data-saved-at="${at}"`), { headers }),
    )
  }
  await cache.add(NO_NETWORK)
  await cache.put(NOTE, Response.json({ viewer, at }))
  // Les fichiers d'une version précédente du site.
  for (const { url } of await cache.keys()) {
    if (!needed.has(new URL(url).pathname)) await cache.delete(url)
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const { origin, pathname } = new URL(request.url)
  if (origin !== self.location.origin) return
  if (request.mode === 'navigate') event.respondWith(openPage(event, pathname))
  // Leur nom change avec leur contenu : une copie est toujours la bonne.
  else if (pathname.startsWith('/_next/static/'))
    event.respondWith(caches.match(pathname).then((kept) => kept ?? fetch(request)))
})

async function openPage(event, pathname) {
  const network = Promise.resolve(event.preloadResponse).then(
    (early) => early ?? fetch(event.request),
  )
  const saved = await caches.match(pathname)
  if (!saved) return network.catch(async () => (await caches.match(NO_NETWORK)) ?? Response.error())
  const working = network.then((response) => {
    if (response.status >= 500) throw new Error(`${response.status}`)
    return response
  })
  return Promise.race([working, wait(PATIENCE_MS).then(() => saved.clone())]).catch(() => saved)
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

self.addEventListener('push', (event) => {
  if (!event.data) return
  let payload
  try {
    payload = event.data.json()
  } catch {
    payload = { title: 'KStage', body: event.data.text() }
  }
  const {
    title = 'KStage',
    body = '',
    url = '/',
    tag,
    icon,
    image,
    actions,
    renotify,
    timestamp,
  } = payload
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      // Icône par artiste quand le payload la porte (comebacks), sinon l'app.
      icon: icon || '/icons/icon-192.png',
      // Badge Android = silhouette MONOCHROME dédiée (le PNG couleur était
      // aplati en pâté gris dans la barre de statut).
      badge: '/icons/badge-96.png',
      // Grande visuelle (Android/desktop) et boutons d'action, si fournis.
      ...(image ? { image } : {}),
      ...(actions ? { actions } : {}),
      // tag : les notifs de même famille se REMPLACENT au lieu de s'empiler
      // (digest du jour, rappels successifs d'un même comeback). Le buzz du
      // remplacement (renotify) est désormais PILOTÉ PAR LE PAYLOAD : les
      // comebacks buzzent (J-1 → « Out now »), le digest se remplace en
      // silence (audit notifs 2026-08-20).
      ...(tag ? { tag, ...(renotify ? { renotify: true } : {}) } : {}),
      // Horodatage de l'EVENT quand fourni (tiroir Android trié par date).
      timestamp: timestamp || Date.now(),
      data: { url },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = event.notification.data?.url ?? '/'
  // Match par PATHNAME : les URLs push portent `?src=push` (attribution
  // analytics) — un includes() sur l'URL complète ne matcherait plus jamais
  // un onglet ouvert (dont l'URL est déjà nettoyée par replaceState).
  const targetPath = new URL(url, self.location.origin).pathname
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (new URL(client.url).pathname === targetPath && 'focus' in client) return client.focus()
      }
      return self.clients.openWindow(url)
    }),
  )
})

// Rotation d'endpoint (2026-08-23). Un navigateur peut invalider une
// souscription à tout moment — mise à jour, purge du profil, expiration côté
// service de push — et émet alors `pushsubscriptionchange`. Sans ce listener,
// la nouvelle souscription n'était connue de personne : le navigateur se
// croyait abonné, la base gardait un endpoint mort, plus rien n'arrivait.
//
// Un SW ne peut pas appeler une server action → route dédiée, authentifiée par
// le cookie de session (même origine, il est envoyé).
function base64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(b64)
  const arr = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) arr[i] = raw.charCodeAt(i)
  return arr
}

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      const oldEndpoint = event.oldSubscription?.endpoint ?? null
      let sub = event.newSubscription ?? null
      if (!sub) {
        // La clé de l'ancienne souscription quand le navigateur la fournit,
        // sinon on la redemande au serveur : re-souscrire sans clé échoue.
        let key = event.oldSubscription?.options?.applicationServerKey ?? null
        if (!key) {
          const res = await fetch('/api/push/rotate')
          if (!res.ok) return
          key = base64ToUint8Array((await res.json()).key)
        }
        sub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        })
      }
      await fetch('/api/push/rotate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oldEndpoint, subscription: sub.toJSON() }),
      })
    })(),
  )
})
