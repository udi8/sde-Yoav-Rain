import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSeasonSummaries } from '../hooks/useSeasonSummaries';
import { useSeasonReadings } from '../hooks/useSeasonReadings';
import { FieldHero } from '../components/FieldHero';
import { InstallNotifyBar } from '../components/InstallNotifyBar';
import { WhatsAppJoinButton } from '../components/WhatsAppJoinButton';
import { RainGauge } from '../components/RainGauge';
import { SeasonChart } from '../components/SeasonChart';
import { SeasonCompareChart } from '../components/SeasonCompareChart';
import { ReadingsTable } from '../components/ReadingsTable';
import { currentSeason, seasonLabel, sortedSeasons } from '../utils/season';
import { FULL_SEASON_AVERAGE_MM } from '../utils/historicalAverage';
import { formatWeekdayShortIL } from '../utils/format';
import './PublicPage.css';

export function PublicPage() {
  const nowSeason = currentSeason();
  const [selectedSeason, setSelectedSeason] = useState(nowSeason);

  // Season totals only (one tiny doc per season) — used for the season
  // picker's options, the comparison chart, and the historical average.
  // Keeping this separate from the season-scoped daily readings below is
  // what keeps a public page visit's Firestore reads from scaling with the
  // size of the whole readings collection — see useSeasonSummaries.js.
  const { summaries, loading: summariesLoading, error: summariesError } = useSeasonSummaries();

  // Always include the current season as a selectable option, even before
  // it has any readings — otherwise the <select>'s value (defaulting to
  // nowSeason) matches none of its <option>s and the browser silently
  // displays a different one than what's actually shown below it.
  const seasons = useMemo(() => {
    const fromSummaries = new Set(summaries.map((s) => s.season));
    fromSummaries.add(nowSeason);
    return sortedSeasons([...fromSummaries]);
  }, [summaries, nowSeason]);

  const activeSeason = seasons.includes(selectedSeason) ? selectedSeason : nowSeason;

  // The "today" hero tag always reflects the current season regardless of
  // which season is selected for browsing below, so it needs its own
  // subscription — a separate query from `activeSeasonReadings`, though
  // Firestore's client SDK shares one underlying watch when the two happen
  // to be the same season (the common case).
  const { readings: currentSeasonReadings, loading: currentLoading, error: currentError } =
    useSeasonReadings(nowSeason);
  const { readings: activeSeasonReadings, error: activeError } = useSeasonReadings(activeSeason);

  // Only the very first load shows the page's loading state. Once there's
  // something on screen, picking a different season from the dropdown
  // below re-queries in the background instead of blanking the whole page
  // out and back in — which, besides the flash, was also resetting scroll
  // position on every pick.
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  useEffect(() => {
    if (!summariesLoading && !currentLoading) setHasLoadedOnce(true);
  }, [summariesLoading, currentLoading]);

  const loading = !hasLoadedOnce;
  const error = summariesError || currentError || activeError;

  const latest = currentSeasonReadings[currentSeasonReadings.length - 1] || null;

  const pctOfAvg = latest ? Math.round((latest.cumulativeMm / FULL_SEASON_AVERAGE_MM) * 100) : null;

  // The actual average across every completed season in the system so
  // far — informational only. FULL_SEASON_AVERAGE_MM (the 489 figure) is
  // the one everything else on the page compares against; this just notes
  // how our own recorded seasons compare to it, and updates on its own as
  // more seasons are added.
  const actualAverage = useMemo(() => {
    const completed = summaries.filter((s) => s.season !== nowSeason);
    if (completed.length === 0) return null;
    const totals = completed.map((s) => s.cumulativeMm);
    const avg = totals.reduce((sum, v) => sum + v, 0) / totals.length;
    return { count: totals.length, avg, diff: avg - FULL_SEASON_AVERAGE_MM };
  }, [summaries, nowSeason]);

  const readingsTableRef = useRef(null);

  // Clicking a bar in the chart just highlights that season in place — the
  // chart is what you're looking at, so the page shouldn't jump away from
  // it. Clicking a row in the season list below it is a more deliberate
  // "show me that season's readings" action, so that one still scrolls
  // down to the detail list.
  function handleSelectSeason(season, { scroll = false } = {}) {
    setSelectedSeason(season);
    if (scroll) {
      readingsTableRef.current?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  }

  return (
    <div className="public-page">
      <FieldHero />

      <header className="page-header">
        <div className="container header-row">
          <div className="title-block">
            <span className="kicker">★ מד הגשם ★</span>
            <h1>שדה יואב</h1>
          </div>
          <div className="header-side">
            <span className="season-badge">חורף {seasonLabel(nowSeason)}</span>
            <div className="header-links">
              <WhatsAppJoinButton compact />
              <Link to="/admin/login" className="admin-link">
                כניסת מנהלים
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="container">
        <InstallNotifyBar />

        {loading && <p className="loading">טוען נתונים…</p>}
        {error && <p className="error-msg">שגיאה בטעינת הנתונים: {error.message}</p>}

        {!loading && !error && (
          <>
            <section className="today-tag card">
              <div className="today-tag-top">
                <span className="kicker">
                  {latest ? `גשם היום · ${formatWeekdayShortIL(latest.date)}` : 'גשם היום'}
                </span>
                <span className="punch-hole" aria-hidden="true" />
              </div>

              {latest ? (
                <>
                  <div className="today-tag-hero">
                    <div className="today-tag-main">
                      <div className="today-tag-amount">
                        <span className="today-amount-num">
                          <bdi>{latest.amountMm}</bdi>
                        </span>
                        <span className="today-amount-unit">מ״מ</span>
                      </div>
                      <div className="today-tag-meta">
                        <span>הוזן ע״י</span>
                        <span className="signature">{latest.enteredBy || '—'}</span>
                      </div>
                    </div>
                    <RainGauge total={latest.cumulativeMm} average={FULL_SEASON_AVERAGE_MM} />
                  </div>

                  <div className="today-tag-stats">
                    <div className="today-stat">
                      <span className="today-stat-label">מצטבר לעונה</span>
                      <span className="today-stat-value">
                        <bdi>{latest.cumulativeMm}</bdi> <small>מ״מ</small>
                      </span>
                    </div>
                    <div className="today-stat today-stat-accent">
                      <span className="today-stat-label">מהממוצע ({FULL_SEASON_AVERAGE_MM})</span>
                      <span className="today-stat-value">
                        <bdi>{pctOfAvg}</bdi>%
                      </span>
                    </div>
                  </div>

                  {actualAverage && (
                    <p className="today-tag-note">
                      ממוצע בפועל ({actualAverage.count} עונות במערכת):{' '}
                      <bdi>{Math.round(actualAverage.avg * 10) / 10}</bdi> מ״מ (
                      <bdi>
                        {actualAverage.diff >= 0 ? '+' : ''}
                        {Math.round(actualAverage.diff * 10) / 10}
                      </bdi>
                      )
                    </p>
                  )}
                </>
              ) : (
                <p className="today-empty">אין עדיין נתונים לעונה זו</p>
              )}
            </section>

            <section className="season-select-row">
              <label htmlFor="season-select">היסטוריית עונה:</label>
              <select
                id="season-select"
                value={activeSeason}
                onChange={(e) => setSelectedSeason(e.target.value)}
              >
                {[...seasons].reverse().map((s) => (
                  <option key={s} value={s}>
                    {seasonLabel(s)}
                  </option>
                ))}
              </select>
            </section>

            <section className="season-chart-section">
              <SeasonChart season={activeSeason} readings={activeSeasonReadings} />
            </section>

            <section className="compare-section">
              <SeasonCompareChart
                summaries={summaries}
                currentSeason={nowSeason}
                selectedSeason={activeSeason}
                onSelectSeason={handleSelectSeason}
              />
            </section>

            <section className="readings-section" ref={readingsTableRef}>
              <ReadingsTable
                readings={activeSeasonReadings}
                seasonLabel={seasonLabel(activeSeason)}
              />
            </section>
          </>
        )}
      </main>

      <footer className="page-footer">
        <div className="container">
          <p>
            קיבוץ שדה יואב · נתוני משקעים נאספים מדי בוקר · תודה ל
            <span className="signature">יגאל שרוני</span> על 35 שנות מדידה (<bdi>1991–2026</bdi>), ובהצלחה ל
            <span className="signature">עמיתי גור</span> שממשיך
          </p>
        </div>
      </footer>
    </div>
  );
}
