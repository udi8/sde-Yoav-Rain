import { useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { PullToRefresh } from './components/PullToRefresh';
import { PublicPage } from './pages/PublicPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminPage } from './pages/AdminPage';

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
