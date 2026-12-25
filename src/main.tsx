import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

let lastUpdateCheckAt = 0;
let swReloading = false;

const isLocalOrEnterprise =
  import.meta.env.DEV ||
  (import.meta.env.VITE_EDITION === 'enterprise' &&
    import.meta.env.VITE_STAGING_DEPLOYMENT !== 'true') ||
  (typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'));

if (isLocalOrEnterprise) {
  if ('serviceWorker' in navigator) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker
      .getRegistrations()
      .then(async (regs) => {
        if (regs.length > 0) {
          await Promise.all(regs.map((r) => r.unregister()));
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map((k) => caches.delete(k)));
          }
          if (hadController && !sessionStorage.getItem('tadabbur_dev_sw_cleared')) {
            sessionStorage.setItem('tadabbur_dev_sw_cleared', '1');
            window.location.reload();
          }
        }
      })
      .catch(() => {});
  }
} else {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (swReloading) return;
      swReloading = true;
      window.location.reload();
    });
  }

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;

      const triggerUpdateCheck = (force = false) => {
        const now = Date.now();
        if (!force && now - lastUpdateCheckAt < 60_000) return;
        lastUpdateCheckAt = now;
        registration.update().catch(() => {});
      };

      triggerUpdateCheck(true);
      window.setInterval(() => triggerUpdateCheck(false), 15 * 60_000);
      window.addEventListener('focus', () => triggerUpdateCheck(false));
      window.addEventListener('online', () => triggerUpdateCheck(true));
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          triggerUpdateCheck(false);
        }
      });
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
