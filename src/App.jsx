import { useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { PullToRefresh } from './components/PullToRefresh';
import { PublicPage } from './pages/PublicPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminPage } from './pages/AdminPage';
import { trackBytes, trackUniqueVisit, trackVisit } from './utils/usageTracking';

export default function App() {
  // The service worker sets an icon badge on a new-reading push (iOS
  // needs this explicitly — see public/firebase-messaging-sw.js);
  // opening/focusing the app counts as "seen", so clear it here.
  useEffect(() => {
    function clearBadge() {
      if ('clearAppBadge' in navigator) navigator.clearAppBadge().catch(() => {});
    }
    clearBadge();
    function onVisibilityChange() {
      if (document.visibilityState === 'visible') clearBadge();
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Self-tracked, approximate Hosting bandwidth — see
  // src/utils/usageTracking.js for why this isn't Google's real billing
  // number. transferSize is 0 for cross-origin resources without a
  // Timing-Allow-Origin header (e.g. Google Fonts), so this undercounts
  // somewhat, but it's the only same-origin-safe measurement available
  // from the browser itself.
  useEffect(() => {
    trackVisit();
    trackUniqueVisit();
    function reportBytes() {
      const entries = [
        ...performance.getEntriesByType('navigation'),
        ...performance.getEntriesByType('resource'),
      ];
      const bytes = entries.reduce((sum, e) => sum + (e.transferSize || 0), 0);
      trackBytes(bytes);
    }
    if (document.readyState === 'complete') {
      reportBytes();
    } else {
      window.addEventListener('load', reportBytes, { once: true });
      return () => window.removeEventListener('load', reportBytes);
    }
    return undefined;
  }, []);

  return (
    <AuthProvider>
      <BrowserRouter>
        <PullToRefresh>
          <Routes>
            <Route path="/" element={<PublicPage />} />
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <AdminPage />
                </ProtectedRoute>
              }
            />
          </Routes>
        </PullToRefresh>
      </BrowserRouter>
    </AuthProvider>
  );
}
