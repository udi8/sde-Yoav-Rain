import { useEffect, useState } from 'react';
import { collection, getCountFromServer } from 'firebase/firestore';
import { db } from '../firebase';

function localDayKey() {
  const d = new Date();
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d - tz).toISOString().slice(0, 10);
}

// A one-time fetch (not a live listener — aggregation queries don't need
// to update second-by-second here) of how many distinct browsers visited
// today and this month. See src/utils/usageTracking.js for how a
// "visitor" is identified and the accuracy trade-off versus GA4.
export function useUniqueVisitors() {
  const [today, setToday] = useState(null);
  const [month, setMonth] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const day = localDayKey();
    const monthKey = day.slice(0, 7);
    let cancelled = false;

    Promise.all([
      getCountFromServer(collection(db, 'usageStats', day, 'visitors')),
      getCountFromServer(collection(db, 'usageStatsMonthly', monthKey, 'visitors')),
    ])
      .then(([todaySnap, monthSnap]) => {
        if (cancelled) return;
        setToday(todaySnap.data().count);
        setMonth(monthSnap.data().count);
      })
      .catch((err) => {
        if (!cancelled) setError(err);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { today, month, error };
}
