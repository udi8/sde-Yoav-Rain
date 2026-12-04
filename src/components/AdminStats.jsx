import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { useUsageStats } from '../hooks/useUsageStats';
import { useUniqueVisitors } from '../hooks/useUniqueVisitors';
import { formatDateIL } from '../utils/format';
import './AdminStats.css';

// Fixed Firebase/Cloudflare free-tier (Spark) daily quotas. Google's own
// usage API requires billing enabled (which this project avoids), so
// these numbers come from the app and worker tracking themselves instead
// of a real account reading — see src/utils/usageTracking.js.
const QUOTAS = {
  firestoreReads: 50000,
  hostingBytes: 360 * 1024 * 1024,
  workerRequests: 100000,
};

function statusFor(pct) {
  if (pct >= 85) return 'bad';
  if (pct >= 60) return 'warn';
  return 'ok';
}

function fmtInt(n) {
  return new Intl.NumberFormat('he-IL').format(Math.round(n || 0));
}

function fmtMB(bytes) {
  return (bytes / (1024 * 1024)).toFixed(1);
}

function MetricCard({ label, count, quotaLabel, pct }) {
  const status = statusFor(pct);
  return (
    <div className="usage-card">
      <span className="usage-label">{label}</span>
      <span className="usage-count">
        <bdi>{count}</bdi>
      </span>
      <div className="usage-bar-track">
        <div
          className="usage-bar-fill"
          data-status={status}
          style={{ width: `${Math.min(pct, 100)}%` }}
        />
      </div>
      <div className="usage-bar-row">
        <span className="usage-pct" data-status={status}>
          <bdi>{pct}</bdi>%
        </span>
        <span className="usage-quota">{quotaLabel}</span>
      </div>
    </div>
  );
}

export function AdminStats() {
  const { days, loading } = useUsageStats();
  const { today: uniqueToday, month: uniqueMonth } = useUniqueVisitors();

  const today = days[days.length - 1] || null;
  const history = days.slice(-14).map((d) => ({
    ...d,
    label: formatDateIL(d.date).slice(0, 5),
  }));

  const readsPct = today ? Math.round(((today.firestoreReads || 0) / QUOTAS.firestoreReads) * 100) : 0;
  const bytesPct = today ? Math.round(((today.hostingBytes || 0) / QUOTAS.hostingBytes) * 100) : 0;
  const requestsPct = today ? Math.round(((today.workerRequests || 0) / QUOTAS.workerRequests) * 100) : 0;

  return (
    <div className="card admin-stats-card">
      <h2>סטטיסטיקה ומכסות יומיות</h2>

      {loading && <p className="loading">טוען…</p>}

      {!loading && !today && <p className="today-empty">אין עדיין נתוני שימוש להיום.</p>}

      {!loading && today && (
        <>
          <div className="visitors-row">
            <div className="visitors-tile">
              <span className="visitors-label">מבקרים שונים היום</span>
              <span className="visitors-count">
                <bdi>{uniqueToday ?? '—'}</bdi>
              </span>
            </div>
            <div className="visitors-tile">
              <span className="visitors-label">מבקרים שונים החודש</span>
              <span className="visitors-count">
                <bdi>{uniqueMonth ?? '—'}</bdi>
              </span>
            </div>
          </div>

          <div className="usage-cards">
            <MetricCard
              label="קריאות Firestore"
              count={fmtInt(today.firestoreReads)}
              quotaLabel={`מתוך ${fmtInt(QUOTAS.firestoreReads)} ליום`}
              pct={readsPct}
            />
            <MetricCard
              label="רוחב פס (Hosting)"
              count={`${fmtMB(today.hostingBytes)} MB`}
              quotaLabel="מתוך 360 MB ליום"
              pct={bytesPct}
            />
            <MetricCard
              label="בקשות ל-Worker"
              count={fmtInt(today.workerRequests)}
              quotaLabel={`מתוך ${fmtInt(QUOTAS.workerRequests)} ליום`}
              pct={requestsPct}
            />
          </div>

          {history.length > 1 && (
            <div className="usage-trend">
              <h3>קריאות Firestore — 14 ימים אחרונים</h3>
              <ResponsiveContainer width="100%" height={160}>
                <AreaChart data={history} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--grid)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="var(--ink)"
                    tick={{ fontFamily: 'Assistant', fontSize: 11, fill: 'var(--ink-muted)' }}
                  />
                  <YAxis
                    stroke="var(--ink)"
                    tick={{ fontFamily: 'Assistant', fontSize: 11, fill: 'var(--ink-muted)' }}
                    width={48}
                  />
                  <ReferenceLine
                    y={QUOTAS.firestoreReads}
                    stroke="var(--earth)"
                    strokeDasharray="6 4"
                    strokeWidth={1.5}
                  />
                  <Tooltip
                    formatter={(value) => [`${fmtInt(value)} קריאות`, null]}
                    contentStyle={{
                      background: 'var(--tag)',
                      border: '1.5px dashed var(--earth)',
                      borderRadius: 2,
                      fontFamily: 'Assistant, sans-serif',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="firestoreReads"
                    stroke="var(--green)"
                    fill="var(--green)"
                    fillOpacity={0.3}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          <p className="usage-note">
            הערכה עצמית, לא מספר מדויק מחשבון Google — Firebase (Spark) לא מאפשר לבדוק
            את המכסה האמיתית בלי להפעיל חיוב בפרויקט. כל כניסה לאתר סופרת בעצמה כמה
            מסמכים התקבלו וכמה בייטים הורדו, וה-Worker סופר את עצמו — קרוב למספר
            האמיתי, נוטה להערכת-יתר ולא להערכת-חסר. מספר המבקרים השונים מבוסס על
            מזהה אנונימי שנשמר בדפדפן — מי שמנקה היסטוריה או נכנס ממכשיר נוסף נספר
            פעמיים; ל-Google Analytics יש מדידה מדויקת יותר.
          </p>
        </>
      )}
    </div>
  );
}
