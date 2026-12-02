import { doc, increment, setDoc } from 'firebase/firestore';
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
