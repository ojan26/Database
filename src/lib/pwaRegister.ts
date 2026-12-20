// PWA & Service Worker Registration Helper with Cache Management & Update Triggers

export interface PwaInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let deferredPrompt: PwaInstallPromptEvent | null = null;
const installListeners = new Set<(canInstall: boolean) => void>();
const updateListeners = new Set<() => void>();

let swRegistration: ServiceWorkerRegistration | null = null;

// Register Service Worker with Auto Update Detection & Cache Optimization
export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        swRegistration = registration;
        console.log('[PWA] Service Worker registered successfully with scope:', registration.scope);

        // Trigger immediate update check so cached UI themes stay fresh
        registration.update().catch((e) => console.warn('[PWA] SW Update check error:', e));

        // Check for service worker updates periodically (every 1 hour)
        setInterval(() => {
          registration.update().catch((e) => console.warn('[PWA] SW Update check error:', e));
        }, 60 * 60 * 1000);

        // Listen for new worker installed
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                console.log('[PWA] New version of application is ready in cache.');
                updateListeners.forEach((cb) => cb());
              }
            });
          }
        });
      })
      .catch((error) => {
        console.warn('[PWA] Service Worker registration failed:', error);
      });
  });

  // Capture PWA installation prompt
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredPrompt = e as PwaInstallPromptEvent;
    installListeners.forEach((callback) => callback(true));
  });

  // Check if app was installed
  window.addEventListener('appinstalled', () => {
    console.log('[PWA] Application installed successfully');
    deferredPrompt = null;
    installListeners.forEach((callback) => callback(false));
  });
}

// Subscribe to update notifications
export function subscribePwaUpdate(callback: () => void): () => void {
  updateListeners.add(callback);
  return () => {
    updateListeners.delete(callback);
  };
}

// Force Update Application Cache
export async function forceUpdatePwa(): Promise<void> {
  if (swRegistration && swRegistration.waiting) {
    swRegistration.waiting.postMessage({ action: 'skipWaiting' });
  }
  window.location.reload();
}

// Clear Service Worker Cache completely
export async function clearPwaCache(): Promise<boolean> {
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      console.log('[PWA] All cache stores deleted successfully.');
      return true;
    }
    return false;
  } catch (err) {
    console.error('[PWA] Error clearing caches:', err);
    return false;
  }
}

// Subscribe to install availability
export function subscribePwaInstall(callback: (canInstall: boolean) => void): () => void {
  installListeners.add(callback);
  callback(!!deferredPrompt);
  return () => {
    installListeners.delete(callback);
  };
}

// Trigger PWA Installation Dialog
export async function triggerPwaInstall(): Promise<boolean> {
  if (!deferredPrompt) {
    return false;
  }
  try {
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    deferredPrompt = null;
    installListeners.forEach((callback) => callback(false));
    return choice.outcome === 'accepted';
  } catch (err) {
    console.error('[PWA] Error triggering install prompt:', err);
    return false;
  }
}

// Check if running as standalone PWA
export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true ||
    document.referrer.includes('android-app://')
  );
}
