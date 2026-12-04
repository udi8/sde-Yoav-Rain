import { doc, increment, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

// Self-tracked, approximate usage — not Google's real billing counters
// (Cloud Monitoring's usage API requires billing enabled, which this
// project deliberately avoids on the free Spark plan). Counts every
// Firestore snapshot's docs as "reads" regardless of cache state, which
// slightly over- rather than under-counts versus Firestore's own
// resumed-listener billing rules — the safer direction for a dashboard
// whose whole point is flagging quota risk early.
function todayKey() {
  const d = new Date();
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d - tz).toISOString().slice(0, 10);
}

async function bump(fields) {
  try {
    await setDoc(doc(db, 'usageStats', todayKey()), fields, { merge: true });
  } catch {
    // best-effort — never let usage tracking break the page
  }
}

export function trackReads(count) {
  if (count > 0) bump({ firestoreReads: increment(count) });
}

export function trackBytes(bytes) {
  if (bytes > 0) bump({ hostingBytes: increment(Math.round(bytes)) });
}

export function trackVisit() {
  bump({ visits: increment(1) });
}

// A persistent per-browser id (not tied to any identity) so repeat visits
// from the same browser mark the same slot instead of a new one each
// time — that's what turns "a write per visit" into "a count of distinct
// visitors". Not as accurate as GA4 (clearing site data or a second
// device makes a "new" visitor), but good enough for a rough daily/
// monthly figure without leaving the app.
function getVisitorId() {
  try {
    let id = localStorage.getItem('visitor-id');
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem('visitor-id', id);
    }
    return id;
  } catch {
    return null; // private browsing / blocked storage — skip unique tracking
  }
}

export async function trackUniqueVisit() {
  const id = getVisitorId();
  if (!id) return;
  const day = todayKey();
  const month = day.slice(0, 7);
  try {
    await Promise.all([
      setDoc(doc(db, 'usageStats', day, 'visitors', id), { ts: serverTimestamp() }, { merge: true }),
      setDoc(doc(db, 'usageStatsMonthly', month, 'visitors', id), { ts: serverTimestamp() }, { merge: true }),
    ]);
  } catch {
    // best-effort
  }
}
