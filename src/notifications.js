import { getToken, onMessage } from 'firebase/messaging';
import { getMessagingIfSupported } from './firebase';

const TOPIC = 'new-rain-reading';
const WORKER_URL = import.meta.env.VITE_NOTIFY_WORKER_URL;
const VAPID_KEY = import.meta.env.VITE_FCM_VAPID_KEY;

export function isPushConfigured() {
  return Boolean(WORKER_URL && VAPID_KEY);
}

export function isPushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export function pushPermission() {
  return isPushSupported() ? Notification.permission : 'unsupported';
}

async function registerSW() {
  return navigator.serviceWorker.register('/firebase-messaging-sw.js');
}

// onMessage() adds a listener rather than replacing one, so calling
// enablePushNotifications() more than once (e.g. the button clicked
// twice) would otherwise fire the same incoming message through two
// listeners — two separate Notification() calls, i.e. a duplicate.
let foregroundListenerRegistered = false;

// Requests notification permission, registers the device's FCM token with
// the shared topic (via the Cloudflare Worker, since that call needs a
// credential that can't live in the browser — see worker/README.md), and
// wires up the foreground case (the service worker only handles push
// while the tab isn't focused).
export async function enablePushNotifications() {
  if (!isPushSupported()) throw new Error('הדפדפן הזה לא תומך בהתראות');
  if (!isPushConfigured()) throw new Error('שירות ההתראות עדיין לא מוגדר');

  const registration = await registerSW();
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('ההרשאה להתראות נדחתה');

  const messaging = await getMessagingIfSupported();
  if (!messaging) throw new Error('הדפדפן הזה לא תומך בהתראות');

  const token = await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration });
  if (!token) throw new Error('לא התקבל טוקן התראות');

  // If the device's token rotated since the last time this ran, tell the
  // worker to drop the old one from the topic first — otherwise the same
  // device ends up with two live registrations and gets every message
  // twice (see worker/src/index.js).
  const previousToken = localStorage.getItem('push-fcm-token');
  const res = await fetch(`${WORKER_URL}/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, topic: TOPIC, previousToken }),
  });
  if (!res.ok) throw new Error('הרישום להתראות נכשל');
  localStorage.setItem('push-fcm-token', token);

  if (!foregroundListenerRegistered) {
    foregroundListenerRegistered = true;
    const seenMessageIds = new Set();
    onMessage(messaging, (payload) => {
      // FCM's "at-least-once" delivery can redeliver the same message —
      // see the matching check in public/firebase-messaging-sw.js.
      if (payload.messageId) {
        if (seenMessageIds.has(payload.messageId)) return;
        seenMessageIds.add(payload.messageId);
      }
      if (Notification.permission !== 'granted') return;
      const title = payload.notification?.title || 'מד-גשם שדה יואב';
      // Same tag as the service worker's showNotification() — see the
      // comment there for why.
      new Notification(title, {
        body: payload.notification?.body,
        icon: '/icons/icon-192.png',
        tag: 'new-rain-reading',
      });
    });
  }

  localStorage.setItem('push-enabled', '1');
}

export function pushAlreadyEnabled() {
  return localStorage.getItem('push-enabled') === '1' && pushPermission() === 'granted';
}

// Fire-and-forget: a failed or unconfigured notify should never block or
// fail the reading save itself.
export async function notifyNewReading({ idToken, title, body, url }) {
  if (!WORKER_URL) return;
  try {
    await fetch(`${WORKER_URL}/notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ topic: TOPIC, title, body, url }),
    });
  } catch {
    // best-effort
  }
}
