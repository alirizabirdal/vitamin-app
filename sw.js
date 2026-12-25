// Yeni sürüm her zaman önce internetten alınır; bağlantı yoksa ya da çok yavaşsa son hâli açılır.
const DEPO = 'pencere-1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const ad of await caches.keys()) if (ad !== DEPO) await caches.delete(ad);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || u.pathname.startsWith('/api/')) return;
  const sayfa = e.request.mode === 'navigate';
  if (!sayfa && !/\.(png|webmanifest)$/.test(u.pathname)) return;
  const ad = sayfa ? '/' : u.pathname;
  const ag = (async () => {
    const r = await fetch(e.request);
    if (r.ok && !r.redirected) await (await caches.open(DEPO)).put(ad, r.clone());
    return r;
  })();
  e.waitUntil(ag.catch(() => {}));
  e.respondWith((async () => {
    const eski = await (await caches.open(DEPO)).match(ad);
    if (!eski) return ag;
    const bekle = new Promise(c => setTimeout(() => c(null), 3000));
    const yeni = await Promise.race([ag.catch(() => null), bekle]);
    return yeni && yeni.status < 500 ? yeni : eski;
  })());
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Vitamin saati', {
    body: d.body || 'Miyav! Vitamininizi içmeyi unutmayın.',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: 'vitamin',
    data: { url: '/' }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if ('focus' in c) return c.focus();
    return self.clients.openWindow('/');
  }));
});
