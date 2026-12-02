import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { trackReads } from '../utils/usageTracking';

// One doc per season (`{ season, date, cumulativeMm }` — the season's last
// reading), kept in sync by src/utils/seasonSummary.js on every admin save.
// Stays tiny forever regardless of how many daily readings pile up, so the
// cross-season comparison chart and the historical-average figure can read
// it instead of the full (and ever-growing) `readings` collection — see
// useSeasonReadings.js for why that split matters.
export function useSeasonSummaries() {
  const [summaries, setSummaries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    return onSnapshot(
      collection(db, 'seasonSummaries'),
      (snap) => {
        setSummaries(snap.docs.map((d) => d.data()));
        setLoading(false);
        trackReads(snap.docs.length);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );
  }, []);

  return { summaries, loading, error };
}
