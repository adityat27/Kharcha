// Lets Kharcha open at once, with or without internet. Each version is stored whole, so old and new files never mix.
// Your expenses are never stored here. Change the number below with every new version.
const CACHE = 'kharcha-17';
const FILES = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'vendor/preact-htm.js', 'app/style.css', 'app/first.js', 'app/plate.jpg', 'app/silver.webp', 'app/spin.js', 'app/coin.webp', 'app/icon.webp', 'app/coin-dark.webp', 'app/core.js', 'app/art.js', 'app/pictures.js', 'app/chalk.js', 'app/data.js', 'app/app.js', 'fonts/rubik.woff2', 'fonts/rubik-ext.woff2', 'icons/icon-192.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('kharcha-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch (_) {}
  e.waitUntil(self.registration.showNotification(d.title || 'Kharcha', { body: d.body || '', icon: 'icons/icon-192.png', tag: d.tag || 'kharcha' }));
});
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((w) => (w.length ? w[0].focus() : self.clients.openWindow('./')))); });
