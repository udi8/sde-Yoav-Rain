// Runs in the background (even when the site isn't open) so push
// notifications can show up before the page is ever loaded. Firebase looks
// for this exact file at the site root, so it can't move or be renamed.
//
// The Firebase config values below aren't secrets — they're the same
// public client config shipped in every page load (see src/firebase.js).
// Access to data is controlled by Firestore security rules, not by hiding
// these values.
importScripts('https://www.gstatic.com/firebasejs/12.18.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.18.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyCDH2s1pw-27o7DOdg43LKZrs4XPFrmFnw',
  authDomain: 'sde-yoav-rain.firebaseapp.com',
  projectId: 'sde-yoav-rain',
  storageBucket: 'sde-yoav-rain.firebasestorage.app',
  messagingSenderId: '552131953158',
  appId: '1:552131953158:web:baecf3a766f24a36987987',
});

// Without this, a newly deployed service worker sits "waiting" until every
// open tab/instance of the installed app is fully closed — so a code fix
// here wouldn't actually take effect until then. This makes a new version
// take over the moment it's installed instead.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

const messaging = firebase.messaging();

// FCM only promises "at-least-once" delivery — it can and does sometimes
// redeliver the exact same message to the exact same device, by design
// (not a bug on our end). Cache Storage (not a plain variable) survives
// the service worker being restarted between the two deliveries, which a
// single in-memory Set wouldn't.
async function isDuplicateMessage(messageId) {
  if (!messageId) return false;
  const cache = await caches.open('fcm-dedup-v1');
  const key = new Request('https://dedup.local/' + messageId);
  if (await cache.match(key)) return true;
  await cache.put(key, new Response('1'));
  return false;
}

// Background messages (app closed or in another tab) show as a system
// notification; foreground messages are handled in src/notifications.js
// instead, since the page is already open.
messaging.onBackgroundMessage(async (payload) => {
  if (await isDuplicateMessage(payload.messageId)) return;

  const title = payload.notification?.title || 'מד-גשם שדה יואב';
  const options = {
    body: payload.notification?.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { url: payload.data?.url || '/' },
    // Same tag as the foreground Notification() in src/notifications.js —
    // if both the service worker and an open tab end up handling the same
    // push (the browser's foreground/background split isn't airtight),
    // the second call replaces the first instead of showing twice.
    tag: 'new-rain-reading',
  };
  self.registration.showNotification(title, options);

  // Android shows an icon badge for installed PWAs on its own, based on
  // unread notifications — only iOS needs this explicit call (16.4+,
  // installed home-screen apps only). Cleared when the app is opened —
  // see the clearAppBadge() call in src/App.jsx.
  // Badging lives on Navigator, not ServiceWorkerRegistration — `self` in
  // a service worker exposes it as `self.navigator`, same object as
  // `navigator` in the page.
  if ('setAppBadge' in self.navigator) {
    self.navigator.setAppBadge(1).catch(() => {});
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // Never open an off-site URL from a push, even if one somehow got in.
  const target = new URL(event.notification.data?.url || '/', self.location.origin);
  const url = target.origin === self.location.origin ? target.href : '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const existing = clients.find((c) => c.url.includes(self.location.origin));
      if (existing) return existing.focus();
      return self.clients.openWindow(url);
    })
  );
});
