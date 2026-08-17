// PWA & Service Worker Registration Helper

export interface PwaInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let deferredPrompt: PwaInstallPromptEvent | null = null;
const installListeners = new Set<(canInstall: boolean) => void>();

// Register Service Worker
export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        console.log('[PWA] Service Worker registered with scope:', registration.scope);

        // Check for updates periodically
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                console.log('[PWA] New content is available; please refresh.');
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
