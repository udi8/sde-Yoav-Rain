# sde-yoav-notify (Cloudflare Worker)

Tiny backend for push notifications on the rain-gauge site. Sending FCM
messages requires a short-lived OAuth2 token minted from the Firebase
service account — a secret that must never ship to the browser — so this
one small endpoint holds it instead, separate from the Firebase Spark
(free) project itself.

## Deploy

```bash
cd worker
npm install
npx wrangler deploy
```

## One-time secrets setup

Values come from `firebase-adminsdk-key.json` (`client_email`, `private_key`):

```bash
npx wrangler secret put FIREBASE_CLIENT_EMAIL
npx wrangler secret put FIREBASE_PRIVATE_KEY
```

`FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY` and `ALLOWED_ORIGINS` are plain
(non-secret) vars already in `wrangler.toml`.

## Endpoints

- `POST /subscribe` `{ token, topic }` — subscribes an FCM device token to
  a topic. No auth — worst case is a junk token subscribed to the topic.
- `POST /notify` `{ topic, title, body, url }`, header
  `Authorization: Bearer <firebase-id-token>` — sends a notification to
  the topic. Requires a signed-in Firebase user (verified via Firebase's
  own `accounts:lookup` endpoint, no extra crypto needed on our side).
