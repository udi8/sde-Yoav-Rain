import { useMemo, useRef, useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { seasonForDate, seasonLabel } from '../utils/season';
import { formatDateIL } from '../utils/format';
import { formatAdminName } from '../utils/adminName';
import { buildDailyReadingMessage, buildWhatsAppShareUrl } from '../utils/whatsapp';
import { notifyNewReading } from '../notifications';
import { updateSeasonSummaryIfNewer } from '../utils/seasonSummary';
import { DateField } from './DateField';

function todayISO() {
  const d = new Date();
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d - tz).toISOString().slice(0, 10);
}

export function AdminDailyForm({ readings }) {
  const { user, adminProfile } = useAuth();
  const [date, setDate] = useState(todayISO());
  const [amountMm, setAmountMm] = useState('');
  const [cumulativeOverride, setCumulativeOverride] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const amountRef = useRef(null);

  const season = seasonForDate(date);

  const previousCumulative = useMemo(() => {
    const seasonReadings = readings
      .filter((r) => r.season === season && r.date < date)
      .sort((a, b) => (a.date < b.date ? 1 : -1));
    return seasonReadings[0]?.cumulativeMm ?? 0;
  }, [readings, season, date]);

  const computedCumulative =
    amountMm !== '' ? Math.round((previousCumulative + Number(amountMm)) * 10) / 10 : previousCumulative;

  function handleDateChange(value) {
    setDate(value);
    setCumulativeOverride('');
  }

  function handleAmountChange(value) {
    setAmountMm(value);
    setCumulativeOverride('');
    if (message?.type === 'error') setMessage(null);
  }

  async function saveReading() {
    const cumulativeMm = cumulativeOverride !== '' ? Number(cumulativeOverride) : computedCumulative;
    await setDoc(doc(db, 'readings', date), {
      date,
      season,
      amountMm: Number(amountMm),
      cumulativeMm,
      note: null,
      source: 'manual',
      enteredBy: formatAdminName(adminProfile) || user?.displayName || user?.email || null,
    });
    await updateSeasonSummaryIfNewer(season, date, cumulativeMm);
    return cumulativeMm;
  }

  async function pushRainNotification(cumulativeMm) {
    const idToken = await user?.getIdToken().catch(() => null);
    if (!idToken) return;
    await notifyNewReading({
      idToken,
      title: '🌧️ עדכון גשם חדש',
      body: `${formatDateIL(date)} — ${amountMm} מ״מ, מצטבר ${cumulativeMm} מ״מ`,
      url: '/',
    });
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const cumulativeMm = await saveReading();
      await pushRainNotification(cumulativeMm);
      setMessage({
        type: 'ok',
        text: `נשמר: ${formatDateIL(date)} — ${amountMm} מ״מ, מצטבר ${cumulativeMm} מ״מ`,
      });
      setAmountMm('');
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAndShare() {
    // The button stays clickable even with no amount yet — a greyed-out
    // button with no explanation read as "broken". Say what's missing instead.
    if (amountMm === '') {
      setMessage({ type: 'error', text: 'קודם צריך להזין כמות גשם (אפשר גם 0)' });
      amountRef.current?.focus();
      return;
    }
    // Open the tab synchronously, in direct response to the click, and
    // navigate it once the save finishes — opening it only after the
    // `await` below would get it blocked as a popup on iOS Safari.
    const shareTab = window.open('', '_blank');
    // Opened without 'noopener' (that would return null and lose the
    // handle), so cut the back-reference by hand — otherwise the page we
    // navigate it to could redirect this signed-in admin tab.
    if (shareTab) shareTab.opener = null;
    setSaving(true);
    setMessage(null);
    try {
      const cumulativeMm = await saveReading();
      const text = buildDailyReadingMessage({
        dateLabel: formatDateIL(date),
        amountMm: Number(amountMm),
        cumulativeMm,
        seasonLabel: seasonLabel(season),
      });
      const url = buildWhatsAppShareUrl(text);
      if (shareTab) {
        shareTab.location.href = url;
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      await pushRainNotification(cumulativeMm);
      setMessage({
        type: 'ok',
        text: `נשמר: ${formatDateIL(date)} — ${amountMm} מ״מ, מצטבר ${cumulativeMm} מ״מ`,
      });
      setAmountMm('');
    } catch (err) {
      shareTab?.close();
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="admin-form" onSubmit={handleSave}>
      <div className="field">
        <label htmlFor="date">תאריך</label>
        <DateField id="date" value={date} onChange={handleDateChange} required />
      </div>

      <div className="field">
        <label htmlFor="amount">כמות גשם היום (מ״מ)</label>
        <input
          id="amount"
          ref={amountRef}
          type="number"
          step="0.1"
          min="0"
          inputMode="decimal"
          value={amountMm}
          onChange={(e) => handleAmountChange(e.target.value)}
          required
        />
      </div>

      <div className="field">
        <label htmlFor="cumulative">מצטבר לעונה (מחושב אוטומטית, ניתן לתקן)</label>
        <input
          id="cumulative"
          type="number"
          step="0.1"
          value={cumulativeOverride !== '' ? cumulativeOverride : computedCumulative}
          onChange={(e) => setCumulativeOverride(e.target.value)}
        />
      </div>

      <div className="form-actions">
        <button
          className="btn btn-secondary"
          type="button"
          onClick={handleSaveAndShare}
          disabled={saving}
        >
          {saving ? 'שומר…' : 'שמירה ושליחה בוואטסאפ'}
        </button>
        <button className="btn btn-primary" type="submit" disabled={saving}>
          {saving ? 'שומר…' : 'שמירה'}
        </button>
      </div>

      {message && (
        <p className={message.type === 'ok' ? 'form-msg-ok' : 'form-msg-error'}>{message.text}</p>
      )}
    </form>
  );
}
