// Small, standalone backend for one job: send/manage push notifications
// for the rain-gauge site, which otherwise runs entirely client-side on
// Firebase's free (Spark) tier. It exists because FCM's HTTP v1 API needs
// a short-lived OAuth2 token minted from a service-account credential —
// a credential that must never ship to the browser (it would grant full
// admin access to the Firebase project, not just "send a notification").
//
// Two endpoints:
//   POST /subscribe  — any visitor who opts in: subscribes their device's
//                       FCM token to the shared "new-rain-reading" topic.
//   POST /notify      — only a signed-in user (checked via Firebase's own
//                       token-verification endpoint): sends a notification
//                       to that topic.

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const IID_ADD_URL = 'https://iid.googleapis.com/iid/v1:batchAdd';
const IID_REMOVE_URL = 'https://iid.googleapis.com/iid/v1:batchRemove';

const ALLOWED_TOPICS = ['new-rain-reading'];

let cachedToken = null;
let cachedExpiry = 0;

function corsHeaders(request, env) {
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim());
  const origin = request.headers.get('Origin') || '';
  const allow = allowed.includes(origin) ? origin : allowed[0] || '';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

function json(status, body, cors) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

function base64url(input) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  let str = '';
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function importPrivateKey(pem) {
  const body = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\s/g, '');
  const binary = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey('pkcs8', binary, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, [
    'sign',
  ]);
}

async function getAccessToken(env) {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && now < cachedExpiry - 60) return cachedToken;

  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64url(
    JSON.stringify({
      iss: env.FIREBASE_CLIENT_EMAIL,
      scope: 'https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore',
      aud: TOKEN_URL,
      exp: now + 3600,
      iat: now,
    })
  );
  const unsigned = `${header}.${claimSet}`;
  const key = await importPrivateKey(env.FIREBASE_PRIVATE_KEY);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  const jwt = `${unsigned}.${base64url(signature)}`;

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${jwt}`,
  });
  if (!res.ok) throw new Error(`OAuth token exchange failed: ${await res.text()}`);
  const data = await res.json();
  cachedToken = data.access_token;
  cachedExpiry = now + data.expires_in;
  return cachedToken;
}

// Returns the signed-in user's verified email, or null if the token is
// invalid/unverified — the check is "is this a real signed-in Firebase
// user", not "is this an admin" (that's isAdminEmail below).
async function verifyFirebaseIdToken(idToken, apiKey) {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const user = data.users?.[0];
  if (!user || user.emailVerified !== true || !user.email) return null;
  return user.email;
}

// Mirrors firestore.rules' isAdmin(): admins/{email.lower()} must exist.
// Without this, /notify only checked "is this *some* signed-in Google
// account" — since sign-in itself isn't restricted to admins, anyone with
// a Google account could have sent an arbitrary push to every subscriber.
async function isAdminEmail(email, accessToken, projectId) {
  const docId = encodeURIComponent(email.toLowerCase());
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/admins/${docId}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  return res.status === 200;
}

async function callIid(url, accessToken, topic, token) {
  return fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      access_token_auth: 'true',
    },
    body: JSON.stringify({ to: `/topics/${topic}`, registration_tokens: [token] }),
  });
}

async function readJson(request) {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? body : null;
  } catch {
    return null;
  }
}

function isFcmToken(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 4096;
}

// Only same-site paths: a link in a push notification is opened by the
// service worker, so an absolute/external URL here would be a phishing
// vector if an admin account were ever compromised.
function safePath(url) {
  return typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') ? url : '/';
}

async function handleSubscribe(request, env, cors) {
  const body = await readJson(request);
  const { token, topic, previousToken } = body || {};
  if (!isFcmToken(token) || !ALLOWED_TOPICS.includes(topic)) {
    return json(400, { error: 'bad request' }, cors);
  }

  const accessToken = await getAccessToken(env);

  // A device's FCM token can rotate (e.g. across a service-worker update).
  // If the client remembers its old token, drop it from the topic here so
  // the same device doesn't end up with two live registrations getting
  // every message twice.
  if (isFcmToken(previousToken) && previousToken !== token) {
    await callIid(IID_REMOVE_URL, accessToken, topic, previousToken).catch(() => {});
  }

  const res = await callIid(IID_ADD_URL, accessToken, topic, token);
  return upstreamResult(res, cors);
}

async function handleUnsubscribe(request, env, cors) {
  const body = await readJson(request);
  const { token, topic } = body || {};
  if (!isFcmToken(token) || !ALLOWED_TOPICS.includes(topic)) {
    return json(400, { error: 'bad request' }, cors);
  }

  const accessToken = await getAccessToken(env);
  const res = await callIid(IID_REMOVE_URL, accessToken, topic, token);
  return upstreamResult(res, cors);
}

// Google's error bodies can include project details — log them for
// `wrangler tail`, but never echo them back to the caller.
async function upstreamResult(res, cors) {
  if (res.ok) return json(200, { ok: true }, cors);
  console.error('upstream error', res.status, await res.text());
  return json(502, { error: 'upstream error' }, cors);
}

async function handleNotify(request, env, cors) {
  const auth = request.headers.get('Authorization') || '';
  const idToken = auth.replace(/^Bearer /, '');
  const email = idToken ? await verifyFirebaseIdToken(idToken, env.FIREBASE_API_KEY) : null;
  if (!email) return json(401, { error: 'unauthorized' }, cors);

  const payload = await readJson(request);
  const { topic, title, body, url } = payload || {};
  if (
    !ALLOWED_TOPICS.includes(topic) ||
    typeof title !== 'string' || !title || title.length > 120 ||
    (body != null && (typeof body !== 'string' || body.length > 500))
  ) {
    return json(400, { error: 'bad request' }, cors);
  }
  const link = safePath(url);

  const accessToken = await getAccessToken(env);

  if (!(await isAdminEmail(email, accessToken, env.FIREBASE_PROJECT_ID))) {
    return json(403, { error: 'forbidden: admin only' }, cors);
  }
  const res = await fetch(
    `https://fcm.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/messages:send`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: {
          topic,
          notification: { title, body: body || '' },
          data: { url: link },
          webpush: { fcm_options: { link } },
        },
      }),
    }
  );
  return upstreamResult(res, cors);
}

// Self-tracked, approximate — same reasoning as src/utils/usageTracking.js
// on the client: Cloud Monitoring's real usage API needs billing enabled,
// which this project avoids, so the worker counts its own requests into
// the same daily usageStats doc the client writes to.
async function trackWorkerRequest(env) {
  try {
    const accessToken = await getAccessToken(env);
    const day = new Date().toISOString().slice(0, 10);
    const name = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/usageStats/${day}`;
    await fetch(
      `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents:commit`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          writes: [
            {
              update: { name, fields: {} },
              updateMask: { fieldPaths: [] },
              updateTransforms: [{ fieldPath: 'workerRequests', increment: { integerValue: '1' } }],
            },
          ],
        }),
      }
    );
  } catch {
    // best-effort — never let usage tracking break a real request
  }
}

export default {
  async fetch(request, env, ctx) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

    const url = new URL(request.url);
    // waitUntil lets this finish after the response is sent, without
    // delaying it or risking cancellation when the isolate would
    // otherwise be torn down.
    ctx.waitUntil(trackWorkerRequest(env));
    try {
      if (url.pathname === '/subscribe' && request.method === 'POST') {
        return await handleSubscribe(request, env, cors);
      }
      if (url.pathname === '/unsubscribe' && request.method === 'POST') {
        return await handleUnsubscribe(request, env, cors);
      }
      if (url.pathname === '/notify' && request.method === 'POST') {
        return await handleNotify(request, env, cors);
      }
      return json(404, { error: 'not found' }, cors);
    } catch (err) {
      console.error('worker error', err);
      return json(500, { error: 'internal error' }, cors);
    }
  },
};
