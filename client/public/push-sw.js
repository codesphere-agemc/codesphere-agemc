// Service worker for phone and desktop notifications only. It shows what the
// server sends (server/utils/webPush.js) and opens the page when tapped. It
// caches nothing, so it never serves an old version of the site.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    // Not our format: show the default text below.
  }
  event.waitUntil(self.registration.showNotification(data.title || 'CodeSphere', {
    body: data.body || '',
    icon: '/favicon1.png',
    vibrate: [180, 80, 180],
    data: { link: data.link || '/' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // Only ever open pages of this site.
  let url = new URL('/', self.location.origin);
  try {
    const wanted = new URL(event.notification.data?.link || '/', self.location.origin);
    if (wanted.origin === self.location.origin) url = wanted;
  } catch {
    // Keep the home page.
  }
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const same = windows.find((client) => client.url === url.href);
    if (same) return same.focus();
    return self.clients.openWindow(url.href);
  })());
});
