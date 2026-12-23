import { registerSW } from 'virtual:pwa-register';

type UpdateListener = (updateAvailable: boolean) => void;

let isInitialized = false;
let updateReady = false;
let reloading = false;
let hadControllerAtBoot = false;
let activeRegistration: ServiceWorkerRegistration | undefined;
let applyUpdateFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
const listeners = new Set<UpdateListener>();

function notify(ready: boolean) {
  updateReady = ready;
  listeners.forEach((cb) => cb(ready));
}

function triggerReloadOnce() {
  if (reloading) return;
  reloading = true;
  window.location.reload();
}

function activateWaitingWorker(registration: ServiceWorkerRegistration) {
  if (registration.waiting) {
    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    return true;
  }
  return false;
}

async function checkForUpdate() {
  if (!activeRegistration) return;
  if (activateWaitingWorker(activeRegistration)) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  try {
    // Force iOS Safari to bypass any HTTP cache on sw.js before checking update
    await fetch('/sw.js', { cache: 'no-store' });
  } catch {
    // Ignore transient offline errors
  }
  activeRegistration.update().catch(() => {});
}

export function initPWAUpdater() {
  if (isInitialized || typeof window === 'undefined') return;
  isInitialized = true;

  if ('serviceWorker' in navigator) {
    hadControllerAtBoot = Boolean(navigator.serviceWorker.controller);

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Automatically reload when a newer SW replaces an older active SW (never on first-ever visit)
      if (hadControllerAtBoot || updateReady) {
        triggerReloadOnce();
      }
    });

    // Ensure Safari sets updateViaCache to 'none' on existing registrations
    if (import.meta.env.PROD) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .catch(() => {});
    }

    // Warm the NetworkFirst page cache once SW is active so offline works even after a single visit
    navigator.serviceWorker.ready
      .then(() => {
        if (navigator.onLine) {
          fetch('/', { cache: 'no-cache' }).catch(() => {});
        }
      })
      .catch(() => {});
  }

  applyUpdateFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      // Fallback if an older waiting worker still emits needRefresh
      if (activeRegistration && activateWaitingWorker(activeRegistration)) {
        return;
      }
      notify(true);
    },
    onRegisteredSW(_swUrl, registration) {
      activeRegistration = registration;
      if (!registration) return;

      // Immediately activate any waiting worker left over from a previous deploy
      activateWaitingWorker(registration);

      // Immediately check network for a fresher sw.js right at boot, then periodically
      void checkForUpdate();
      window.setInterval(() => {
        void checkForUpdate();
      }, 3 * 60 * 1000);
    },
  });

  // Check whenever the PWA resumes on iOS/Android or regains connectivity
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkForUpdate();
    }
  });
  window.addEventListener('pageshow', checkForUpdate);
  window.addEventListener('focus', checkForUpdate);
  window.addEventListener('online', checkForUpdate);
}

export function subscribePWAUpdate(listener: UpdateListener): () => void {
  listeners.add(listener);
  listener(updateReady);
  return () => {
    listeners.delete(listener);
  };
}

export function dismissPWAUpdate() {
  notify(false);
}

export async function applyPWAUpdate() {
  if (reloading) return;

  // Fallback reload if iOS Safari misses controllerchange
  const fallbackTimer = window.setTimeout(() => {
    triggerReloadOnce();
  }, 1200);

  try {
    if (activeRegistration) {
      activateWaitingWorker(activeRegistration);
    }
    if (applyUpdateFn) {
      await applyUpdateFn(true);
    } else {
      window.clearTimeout(fallbackTimer);
      triggerReloadOnce();
    }
  } catch {
    window.clearTimeout(fallbackTimer);
    triggerReloadOnce();
  }
}
