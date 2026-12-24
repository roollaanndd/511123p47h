import { registerSW } from 'virtual:pwa-register';
import { isNativeShell } from './appViewport';
import { keepWorkerWhenOffline, warmCacheAfterFirstVisit } from './pwaOffline';

let registered = false;

/** Register the shared PWA worker for every HTML entry point. */
export function registerPwaServiceWorker() {
  if (registered || typeof window === 'undefined') return;
  // The store app ships its files inside the package; a service worker there
  // would only risk serving an old cached UI after a store update.
  if (isNativeShell()) return;
  registered = true;
  keepWorkerWhenOffline();

  try {
    registerSW({
      immediate: true,
      onOfflineReady() {
        void warmCacheAfterFirstVisit();
      },
      onNeedReload() {
        // Do not reload by itself: a release must not wipe a half-filled
        // wizard. AppUpdateNotification offers "Muat ulang" instead.
      },
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;

        const checkForUpdate = () => {
          if (document.visibilityState !== 'visible') return;
          void registration.update().catch(() => {
            // Offline update checks must never interrupt app use.
          });
        };

        checkForUpdate();
        document.addEventListener('visibilitychange', checkForUpdate);
        window.addEventListener('pageshow', checkForUpdate);
      },
    });
  } catch (error) {
    // PWA support is progressive; the app remains usable if registration fails.
    console.warn('SW registration failed (non-blocking):', error);
  }
}
