import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

// Keeps seasonSummaries/{season} as "that season's latest reading" so the
// cross-season comparison chart and historical average can read one tiny
// doc per season instead of the whole readings collection (see
// useSeasonSummaries.js). Guards against an out-of-order write (e.g. a
// historical backfill entered after a later date already saved) clobbering
// a newer summary with older data.
export async function updateSeasonSummaryIfNewer(season, date, cumulativeMm) {
  const ref = doc(db, 'seasonSummaries', season);
  const snap = await getDoc(ref);
  if (snap.exists() && snap.data().date > date) return;
  await setDoc(ref, { season, date, cumulativeMm });
}
