// Lets Kharcha open quickly and without internet. It always asks for a newer version first.
// Your expenses go straight to Google and are never stored here.
const CACHE = 'kharcha-1';
const FILES = ['./', 'index.html', 'style.css', 'config.js', 'core.js', 'art.js', 'store.js', 'app.js', 'manifest.webmanifest', 'vendor/preact-htm.js', 'fonts/anek-latin.woff2', 'fonts/anek-latin-ext.woff2', 'icons/icon-192.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('kharcha-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), old = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; });
    if (!old) return fresh;
    e.waitUntil(fresh.catch(() => {}));
    if (/\.(png|woff2)$/.test(u.pathname)) return old;                                                       // pictures and letters: instant
    return Promise.race([fresh.catch(() => old), new Promise((r) => setTimeout(() => r(old), 2000))]);        // code: newest, unless the connection is slow
  })());
});
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch (_) {}
  e.waitUntil(self.registration.showNotification(d.title || 'Kharcha', { body: d.body || '', icon: 'icons/icon-192.png', tag: d.tag || 'kharcha' }));
});
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((w) => (w.length ? w[0].focus() : self.clients.openWindow('./')))); });
