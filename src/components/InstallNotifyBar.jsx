import { useState } from 'react';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { enablePushNotifications, isPushConfigured, isPushSupported, pushAlreadyEnabled } from '../notifications';
import './InstallNotifyBar.css';

export function InstallNotifyBar() {
  const { canInstall, installed, promptInstall, isIOS } = useInstallPrompt();
  const [pushEnabled, setPushEnabled] = useState(pushAlreadyEnabled());
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState(null);

  const showInstallRow = !installed && (canInstall || isIOS);
  const showPushRow = isPushSupported() && isPushConfigured() && !pushEnabled;

  if (!showInstallRow && !showPushRow) return null;

  async function handleEnablePush() {
    setPushBusy(true);
    setPushError(null);
    try {
      await enablePushNotifications();
      setPushEnabled(true);
    } catch (err) {
      setPushError(err.message);
    } finally {
      setPushBusy(false);
    }
  }

  return (
    <div className="install-notify-bar">
      {showInstallRow && (
        <div className="install-notify-row">
          {canInstall ? (
            <>
              <span>📱 אפשר להתקין את האתר כאפליקציה בטלפון</span>
              <button type="button" className="btn btn-secondary" onClick={promptInstall}>
                התקנה
              </button>
            </>
          ) : (
            <span>📱 באייפון: לחצו על שיתוף ← ״הוסף למסך הבית״ כדי להתקין כאפליקציה</span>
          )}
        </div>
      )}
      {showPushRow && (
        <div className="install-notify-row">
          <span>🔔 קבלו התראה כשיש עדכון גשם חדש</span>
          <button type="button" className="btn btn-secondary" onClick={handleEnablePush} disabled={pushBusy}>
            {pushBusy ? 'מפעיל…' : 'הפעלת התראות'}
          </button>
          {pushError && <span className="install-notify-error">{pushError}</span>}
        </div>
      )}
    </div>
  );
}
