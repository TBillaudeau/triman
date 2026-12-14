import { registerSW } from 'virtual:pwa-register';

type UpdateListener = (updateAvailable: boolean) => void;

let isInitialized = false;
let updateReady = false;
let reloading = false;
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

function checkForUpdate() {
  if (!activeRegistration) return;
  if (activeRegistration.waiting) {
    notify(true);
    return;
  }
  activeRegistration.update().catch(() => {});
}

export function initPWAUpdater() {
  if (isInitialized || typeof window === 'undefined') return;
  isInitialized = true;

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (updateReady) {
        triggerReloadOnce();
      }
    });
  }

  applyUpdateFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      notify(true);
    },
    onRegisteredSW(_swUrl, registration) {
      activeRegistration = registration;
      if (!registration) return;

      // Immediately detect an update that already finished installing while closed
      if (registration.waiting) {
        notify(true);
      }

      // Check once shortly after launch, then periodically while open
      window.setTimeout(checkForUpdate, 1200);
      window.setInterval(checkForUpdate, 5 * 60 * 1000);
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
    if (activeRegistration?.waiting) {
      activeRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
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
