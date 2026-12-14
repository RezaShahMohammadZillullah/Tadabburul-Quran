/* Service Worker extension for Daily Ayah Notifications (PWA & Desktop) */

const SW_CACHE_NAME = 'noor-daily-ayah-cfg-v1';
const APP_SCOPE_URL = new URL(self.registration.scope);
const APP_BASE_PATH = APP_SCOPE_URL.pathname.endsWith('/') ? APP_SCOPE_URL.pathname : `${APP_SCOPE_URL.pathname}/`;
const appScopedUrl = (path) => {
  const value = String(path);
  if (value.startsWith('http://') || value.startsWith('https://')) return value;
  const relativePath = value.startsWith('/') ? value.slice(1) : value;
  return new URL(`${APP_BASE_PATH}${relativePath}`, APP_SCOPE_URL.origin).href;
};

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const openTab = data.openTab || '';
  const verseKey = data.verseKey || '2:286';
  const targetUrl =
    data.url ||
    (openTab === 'hifz'
      ? appScopedUrl('?openTab=hifz')
      : appScopedUrl(`?dailyAyah=${encodeURIComponent(verseKey)}&openTafsir=1`));

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if (openTab === 'hifz') {
            client.postMessage({ type: 'OPEN_HIFZ_TAB' });
          } else {
            client.postMessage({
              type: 'OPEN_DAILY_AYAH',
              chapterId: data.chapterId || Number(String(verseKey).split(':')[0]) || 2,
              verseNumber: data.verseNumber || Number(String(verseKey).split(':')[1]) || 286,
              verseKey,
              openTafsir: true,
            });
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

self.addEventListener('message', (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'SAVE_DAILY_NOTIFICATION_SNAPSHOT' && msg.payload) {
    event.waitUntil(
      caches.open(SW_CACHE_NAME).then((cache) =>
        cache.put(
          appScopedUrl('daily-ayah-snapshot.json'),
          new Response(JSON.stringify(msg.payload), {
            headers: { 'Content-Type': 'application/json' },
          })
        )
      )
    );
  }
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag !== 'daily-ayah-check') return;
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(SW_CACHE_NAME);
        const res = await cache.match(appScopedUrl('daily-ayah-snapshot.json'));
        if (!res) return;
        const snapshot = await res.json();
        if (!snapshot || !snapshot.enabled || !Array.isArray(snapshot.ayahs) || snapshot.ayahs.length === 0) {
          return;
        }

        const now = new Date();
        const nowMinutes = now.getHours() * 60 + now.getMinutes();
        const scheduledMinutes = (snapshot.hour ?? 8) * 60 + (snapshot.minute ?? 0);
        if (nowMinutes < scheduledMinutes) return;

        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        const todayStamp = `${y}-${m}-${d}`;
        if (snapshot.lastSentDate === todayStamp) return;

        const utcDays = Math.floor(Date.UTC(y, now.getMonth(), now.getDate()) / 86400000);
        const ayah = snapshot.ayahs[Math.abs(utcDays) % snapshot.ayahs.length];
        if (!ayah) return;

        const isBn = snapshot.lang !== 'en';
        const title = isBn
          ? `আজকের আয়াত · সূরা ${ayah.surahNameBn} (${ayah.verseKey})`
          : `Daily Ayah · Surah ${ayah.surahNameEn} (${ayah.verseKey})`;
        const body = isBn ? ayah.meaningBn : ayah.meaningEn;

        await self.registration.showNotification(title, {
          body,
          icon: appScopedUrl('pwa-192x192.png'),
          badge: appScopedUrl('pwa-192x192.png'),
          tag: 'noor-daily-ayah',
          renotify: true,
          data: {
            chapterId: ayah.chapterId,
            verseNumber: ayah.verseNumber,
            verseKey: ayah.verseKey,
            openTafsir: true,
            url: appScopedUrl(`?dailyAyah=${encodeURIComponent(ayah.verseKey)}&openTafsir=1`),
          },
        });

        snapshot.lastSentDate = todayStamp;
        snapshot.lastSentVerseKey = ayah.verseKey;
        await cache.put(
          appScopedUrl('daily-ayah-snapshot.json'),
          new Response(JSON.stringify(snapshot), {
            headers: { 'Content-Type': 'application/json' },
          })
        );
      } catch {
        // ignore background sync failures silently
      }
    })()
  );
});


/* Academy notification delivery: invoked by the Web Push service worker event. */
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : '' };
  }
  const title = payload.title || 'Tadabburul Quran Academy';
  const options = {
    body: payload.body || 'আপনার জন্য নতুন একাডেমি নোটিশ এসেছে।',
    icon: appScopedUrl('pwa-192x192.png'),
    badge: appScopedUrl('pwa-192x192.png'),
    tag: payload.notificationId ? 'academy-notice-' + payload.notificationId : 'academy-notice',
    renotify: true,
    data: {
      url: appScopedUrl(payload.url || '?openTab=hifz'),
      openTab: 'hifz',
      notificationId: payload.notificationId || null,
    },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
