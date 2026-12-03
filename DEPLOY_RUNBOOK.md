# מדריך פריסה מהיר — להעתקה לסשן/סוכן חדש

הפרויקט הזה כולל שלושה חלקים נפרדים שצריך לדעת לפרוס: האתר עצמו (Firebase Hosting), חוקי Firestore, וה-Worker של ההתראות (Cloudflare). זה מסמך תפעולי — "איך מריצים פקודות", לא "איך בונים את הפרויקט מאפס" (לזה יש את `README.md`).

## קבצי ההרשאה הדרושים

שני קבצים, **שניהם ב-`.gitignore`, לא ב-git**:

1. **`firebase-adminsdk-key.json`** (בשורש הפרויקט) — Service Account key של פרויקט Firebase. אם הוא לא קיים בסביבה הנוכחית, יוצרים אותו ב-Firebase Console → ⚙️ Project settings → Service accounts → **Generate new private key**.
2. **`.env`** (בשורש הפרויקט) — ערכי `VITE_FIREBASE_*` מ-Firebase Console → ⚙️ Project settings → Your apps → Web app, פלוס `VITE_NOTIFY_WORKER_URL` ו-`VITE_FCM_VAPID_KEY` (האחרון מ-Project settings → Cloud Messaging → Web configuration). ראה `.env.example` למבנה המדויק.

אם שני הקבצים האלה כבר קיימים בסביבה (כמו בסשן שבו זה נכתב) — **אל תמחק/תחליף אותם** בלי לבדוק קודם עם המשתמש.

## פריסת האתר (Firebase Hosting + Firestore)

```bash
npm run build
export GOOGLE_APPLICATION_CREDENTIALS="$(pwd)/firebase-adminsdk-key.json"
npx -y firebase-tools deploy --only hosting --project sde-yoav-rain
```

לפרוס גם שינוי בכללי Firestore (`firestore.rules`) באותה פקודה:

```bash
npx -y firebase-tools deploy --only firestore:rules,hosting --project sde-yoav-rain
```

**חשוב**: `GOOGLE_APPLICATION_CREDENTIALS` עושה את זה שלא צריך להריץ `firebase login` אינטראקטיבי — זה מה שמאפשר לפרוס מתוך סשן ללא דפדפן. לא צריך להתקין `firebase-tools` גלובלית, `npx -y` מספיק בכל פעם.

## סקריפטים חד-פעמיים מול Firestore (לא דרך האתר)

לדוגמה בדיקת נתונים, backfill, debug — נותנים ל-Node script גישת מנהל מלאה (עוקף את חוקי Firestore):

```js
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { readFileSync } from 'fs';

const key = JSON.parse(readFileSync('/home/user/sde-Yoav-Rain/firebase-adminsdk-key.json', 'utf8'));
initializeApp({ credential: cert(key) });
const db = getFirestore();
// db.collection(...).get() / .set() / וכו'
```

כותבים את הסקריפט לקובץ זמני בשורש הפרויקט (לא ב-`/tmp`, כדי ש-`node_modules` יימצא), מריצים עם `node`, ומוחקים אותו מיד אחרי (`rm -f`) — לא משאירים סקריפטים חד-פעמיים ב-git.

## ה-Worker (Cloudflare) — התראות Push

קוד ב-`worker/`, נפרס בנפרד מהאתר. דורש `CLOUDFLARE_API_TOKEN` — אם אין כבר אחד בסביבה, המשתמש יוצר ב-dash.cloudflare.com → Profile → API Tokens → **Create Token** → תבנית **"Edit Cloudflare Workers"** (לא לגעת בהרשאות שהתבנית ממלאת אוטומטית).

```bash
cd worker
npm install          # פעם ראשונה בלבד
export CLOUDFLARE_API_TOKEN="<הטוקן>"
npx wrangler deploy
```

הסודות של ה-Worker עצמו (`FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` — מתוך `firebase-adminsdk-key.json`) כבר מוגדרים ב-Cloudflare עצמו (לא בקובץ מקומי). אם צריך להגדיר אותם מחדש בפעם ראשונה בסביבה חדשה:

```bash
node -e "const k=require('/home/user/sde-Yoav-Rain/firebase-adminsdk-key.json'); process.stdout.write(k.client_email)" | npx wrangler secret put FIREBASE_CLIENT_EMAIL
node -e "const k=require('/home/user/sde-Yoav-Rain/firebase-adminsdk-key.json'); process.stdout.write(k.private_key)" | npx wrangler secret put FIREBASE_PRIVATE_KEY
```

פרטים נוספים על ה-Worker (נקודות קצה, ארכיטקטורה) ב-`worker/README.md`.

## סדר מומלץ אחרי שינוי קוד

1. `npm run lint && npm run build` — מוודאים שאין שגיאות לפני פריסה.
2. פריסת האתר (ולפעמים גם `firestore:rules`, אם שינית אותם).
3. אם שינית את `worker/src/index.js` — לפרוס אותו בנפרד (`cd worker && npx wrangler deploy`).
4. `git add`, `git commit`, `git push` — **אחרי** שהפריסה הצליחה ואומתה (לא לפני), ורק קבצים שבאמת שייכים ל-git (לא `.env`, לא `firebase-adminsdk-key.json`, לא סקריפטים חד-פעמיים).
