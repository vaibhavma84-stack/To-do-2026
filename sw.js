// Offline support: keep a copy of the app's files on the phone.
// Bump VERSION whenever any file changes so phones pick up the new copy.
const VERSION = 'todo2026-v23';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/store.js', 'js/views.js', 'js/dates.js', 'js/ics.js', 'js/gestures.js', 'js/text.js', 'js/templates.js', 'js/portlog.js', 'js/importer.js', 'js/xlsx.js', 'js/photos.js', 'js/sof.js', 'js/rest.js',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Try the network first so updates arrive quickly; fall back to the saved copy offline.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))),
  );
});

// A tap on a reminder notification brings the app forward and opens that to-do.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const id = e.notification.data && e.notification.data.id;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const client = list[0];
    if (client) {
      client.postMessage({ open: id });
      return client.focus();
    }
    return self.clients.openWindow('./');
  }));
});
