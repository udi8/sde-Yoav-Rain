import { useEffect, useState } from 'react';

// Android/Chrome fires `beforeinstallprompt` when the site is installable
// (valid manifest + service worker); capturing it lets us show our own
// "install" button instead of waiting for the browser's own UI. iOS gives
// no such event — there, installing is a manual "Share → הוסף למסך הבית"
// step the browser alone can trigger, so canInstall stays false there and
// the caller shows instructions instead.
export function useInstallPrompt() {
  const [deferredEvent, setDeferredEvent] = useState(null);
  const [installed, setInstalled] = useState(
    () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
  );

  useEffect(() => {
    function onBeforeInstall(e) {
      e.preventDefault();
      setDeferredEvent(e);
    }
    function onInstalled() {
      setInstalled(true);
      setDeferredEvent(null);
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function promptInstall() {
    if (!deferredEvent) return;
    deferredEvent.prompt();
    const { outcome } = await deferredEvent.userChoice;
    if (outcome === 'accepted') setInstalled(true);
    setDeferredEvent(null);
  }

  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);

  return { canInstall: Boolean(deferredEvent), installed, promptInstall, isIOS };
}
