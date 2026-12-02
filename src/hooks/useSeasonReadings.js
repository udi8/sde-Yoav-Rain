import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { trackReads } from '../utils/usageTracking';

// Scoped to one season at a time instead of the whole `readings`
// collection (see useReadings.js) — the public page only ever displays one
// season's daily breakdown at once, so there's no reason for every visit to
// pay for reading every season's history. With ~200+ people potentially
// opening the site after a single push notification, that difference is
// the gap between a few dozen reads and bumping into Firestore's free-tier
// daily read quota.
export function useSeasonReadings(season) {
  const [readings, setReadings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!season) {
      setReadings([]);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    // Clear immediately on a season switch rather than leaving the
    // previous season's docs showing under the new season's heading until
    // the fresh query resolves.
    setReadings([]);
    // No orderBy here on purpose — combined with the equality filter it'd
    // need a composite index; a season's worth of docs is small enough to
    // just sort client-side instead.
    const q = query(collection(db, 'readings'), where('season', '==', season));
    return onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs.map((d) => d.data());
        docs.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
        setReadings(docs);
        setLoading(false);
        trackReads(snap.docs.length);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );
  }, [season]);

  return { readings, loading, error };
}
