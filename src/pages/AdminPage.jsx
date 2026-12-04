import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useReadings } from '../hooks/useReadings';
import { FieldHeader } from '../components/FieldHeader';
import { AdminDailyForm } from '../components/AdminDailyForm';
import { AdminHistoricalForm } from '../components/AdminHistoricalForm';
import { AdminReadingsList } from '../components/AdminReadingsList';
import { AdminManagement } from '../components/AdminManagement';
import { AdminStats } from '../components/AdminStats';
import './AdminPage.css';

export function AdminPage() {
  const { user, signOutUser } = useAuth();
  const { readings, loading } = useReadings();
  const [tab, setTab] = useState('daily');

  return (
    <div className="admin-page">
      <FieldHeader height={80} />
      <div className="container admin-page-body">
      <header className="admin-header">
        <div className="admin-title">
          <h1>ניהול מד-גשם</h1>
          <p className="admin-user">מחובר כ-{user?.email}</p>
        </div>
        <div className="admin-actions">
          <Link to="/" className="btn btn-secondary">
            לעמוד הציבורי
          </Link>
          <button className="btn btn-secondary" onClick={signOutUser}>
            התנתקות
          </button>
        </div>
      </header>

      <div className="tabs-wrap">
        <div className="tabs">
          <button className={tab === 'daily' ? 'tab active' : 'tab'} onClick={() => setTab('daily')}>
            הזנה יומית
          </button>
          <button
            className={tab === 'historical' ? 'tab active' : 'tab'}
            onClick={() => setTab('historical')}
          >
            הזנת נתון היסטורי
          </button>
          <button
            className={tab === 'admins' ? 'tab active' : 'tab'}
            onClick={() => setTab('admins')}
          >
            ניהול מנהלים
          </button>
          <button
            className={tab === 'stats' ? 'tab active' : 'tab'}
            onClick={() => setTab('stats')}
          >
            סטטיסטיקה
          </button>
        </div>
      </div>

      {tab === 'admins' ? (
        <div className="card admin-form-card">
          <h2>מנהלי המערכת</h2>
          <AdminManagement />
        </div>
      ) : tab === 'stats' ? (
        <AdminStats />
      ) : (
        <div className="admin-content">
          <div className="card admin-form-card">
            {tab === 'daily' ? <AdminDailyForm readings={readings} /> : <AdminHistoricalForm />}
          </div>

          <div className="card admin-list-card">
            <h2>רשומות</h2>
            {loading ? <p>טוען…</p> : <AdminReadingsList readings={readings} />}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
