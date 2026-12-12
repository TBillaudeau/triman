import { registerSW } from 'virtual:pwa-register';

type UpdateListener = (updateAvailable: boolean) => void;

let isInitialized = false;
let updateReady = false;
let applyUpdateFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
const listeners = new Set<UpdateListener>();

function notify(ready: boolean) {
  updateReady = ready;
  listeners.forEach((cb) => cb(ready));
}

export function initPWAUpdater() {
  if (isInitialized || typeof window === 'undefined') return;
  isInitialized = true;

  let activeRegistration: ServiceWorkerRegistration | undefined;

  applyUpdateFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      notify(true);
    },
    onRegisteredSW(_swUrl, registration) {
      activeRegistration = registration;
    },
  });

  // Check for newly deployed Cloudflare Pages builds when the PWA returns to foreground
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && activeRegistration) {
      activeRegistration.update().catch(() => {});
    }
  });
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
  if (applyUpdateFn) {
    await applyUpdateFn(true);
  } else {
    window.location.reload();
  }
}
