import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';

// Self-tracked daily usage (see src/utils/usageTracking.js for why this
// isn't Google's real billing numbers). Small collection — one doc per
// day, forever — so fetching it in full here is fine.
export function useUsageStats() {
  const [days, setDays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    return onSnapshot(
      collection(db, 'usageStats'),
      (snap) => {
        const docs = snap.docs
          .map((d) => ({ date: d.id, ...d.data() }))
          .sort((a, b) => (a.date < b.date ? -1 : 1));
        setDays(docs);
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );
  }, []);

  return { days, loading, error };
}
