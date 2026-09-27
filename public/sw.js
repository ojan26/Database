// Service Worker for EduMaster PWA - Optimized High-Performance Multi-Tier Caching
const VERSION = 'v3.1.1';
const CACHE_STATIC_NAME = `edumaster-static-${VERSION}`;
const CACHE_DYNAMIC_NAME = `edumaster-dynamic-${VERSION}`;
const CACHE_FONTS_NAME = `edumaster-fonts-${VERSION}`;
const CACHE_IMAGES_NAME = `edumaster-images-${VERSION}`;

// Pre-cached App Shell & Core Assets
const STATIC_APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.ico',
  '/ICON.ico',
  '/ICON.webp',
  '/ICON.png',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png'
];

// Max items limits for dynamic caches
const MAX_DYNAMIC_ITEMS = 60;
const MAX_IMAGE_ITEMS = 80;

// Helper: Trim Cache size to avoid storage quota overflow
async function trimCache(cacheName, maxItems) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length > maxItems) {
      // Remove the oldest cache entry (FIFO)
      await cache.delete(keys[0]);
      await trimCache(cacheName, maxItems);
    }
  } catch (err) {
    console.warn('[SW Cache Trim]', err);
  }
}

// 1. Install Event - Pre-cache core application shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_STATIC_NAME)
      .then((cache) => {
        console.log('[Service Worker] Pre-caching core application shell...');
        return Promise.allSettled(
          STATIC_APP_SHELL.map((url) =>
            fetch(url, { cache: 'no-cache' }).then((res) => {
              if (res && res.status === 200) {
                return cache.put(url, res);
              }
            }).catch(e => console.warn('[SW Pre-cache item failed]', url, e))
          )
        );
      })
      .then(() => self.skipWaiting())
  );
});

// 2. Activate Event - Clean up obsolete cache versions and claim immediate control
self.addEventListener('activate', (event) => {
  const currentCaches = [
    CACHE_STATIC_NAME,
    CACHE_DYNAMIC_NAME,
    CACHE_FONTS_NAME,
    CACHE_IMAGES_NAME
  ];

  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheName.startsWith('edumaster-') && !currentCaches.includes(cacheName)) {
              console.log('[Service Worker] Deleting legacy cache:', cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => self.clients.claim())
  );
});

// 3. Message Event - Allow client to trigger cache purge, update, or skipWaiting
self.addEventListener('message', (event) => {
  if (!event.data) return;

  if (event.data.action === 'skipWaiting') {
    self.skipWaiting();
  }

  if (event.data.action === 'clearCache') {
    event.waitUntil(
      caches.keys().then((keys) => {
        return Promise.all(keys.map((k) => caches.delete(k)));
      }).then(() => {
        if (event.source) {
          event.source.postMessage({ type: 'CACHE_CLEARED' });
        }
      })
    );
  }
});

// 4. Fetch Event Handler with Multi-Tier Specialized Strategies
self.addEventListener('fetch', (event) => {
  // Only intercept GET requests
  if (event.request.method !== 'GET') {
    return;
  }

  const url = new URL(event.request.url);

  // Bypass Vite development HMR / dev server internals
  if (url.pathname.startsWith('/@') || url.pathname.includes('__vite') || url.pathname.startsWith('/node_modules/')) {
    return;
  }

  // Bypass Google API & OAuth endpoints (always handled online by app code / IndexedDB fallback)
  if (
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('accounts.google.com') ||
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('supabase.co')
  ) {
    return;
  }

  // STRATEGY A: Google Fonts / External CDN Fonts -> Stale-While-Revalidate with long expiration
  if (url.hostname.includes('fonts.googleapis.com') || url.hostname.includes('fonts.gstatic.com') || url.hostname.includes('cdnjs.cloudflare.com')) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const fetchPromise = fetch(event.request)
          .then((networkRes) => {
            if (networkRes && networkRes.status === 200) {
              const clone = networkRes.clone();
              caches.open(CACHE_FONTS_NAME).then((cache) => cache.put(event.request, clone));
            }
            return networkRes;
          })
          .catch(() => cached);

        return cached || fetchPromise;
      })
    );
    return;
  }

  // Same-origin processing
  if (url.origin === self.location.origin) {
    
    // STRATEGY B: HTML Navigation / Document Requests (SPA App Shell) -> Network First with Immediate Cache Fallback
    if (event.request.mode === 'navigate' || event.request.destination === 'document') {
      event.respondWith(
        fetch(event.request)
          .then((networkRes) => {
            if (networkRes && networkRes.status === 200) {
              const clone = networkRes.clone();
              caches.open(CACHE_STATIC_NAME).then((cache) => {
                cache.put(event.request, clone);
              });
            }
            return networkRes;
          })
          .catch(async () => {
            // Offline: Serve cached navigation request or fallback to index.html
            const cached = await caches.match(event.request);
            if (cached) return cached;
            const appShell = await caches.match('/index.html');
            if (appShell) return appShell;
            return new Response('Offline - Aplikasi EduMaster Siap Digunakan Secara Offline', {
              status: 200,
              headers: { 'Content-Type': 'text/html; charset=utf-8' }
            });
          })
      );
      return;
    }

    // STRATEGY C: Static Bundled Assets (JS, CSS, WASM) -> Cache First with Background Revalidation
    const isCodeAsset =
      url.pathname.startsWith('/assets/') ||
      url.pathname.endsWith('.js') ||
      url.pathname.endsWith('.css') ||
      url.pathname.endsWith('.wasm');

    if (isCodeAsset) {
      event.respondWith(
        caches.match(event.request).then((cached) => {
          if (cached) {
            // Revalidate in background for fast updates
            fetch(event.request)
              .then((networkRes) => {
                if (networkRes && networkRes.status === 200) {
                  const clone = networkRes.clone();
                  caches.open(CACHE_STATIC_NAME).then((cache) => {
                    cache.put(event.request, clone);
                    trimCache(CACHE_STATIC_NAME, MAX_DYNAMIC_ITEMS);
                  });
                }
              })
              .catch(() => {});
            return cached;
          }

          // Fetch from network and save to cache
          return fetch(event.request)
            .then((networkRes) => {
              if (networkRes && networkRes.status === 200) {
                const clone = networkRes.clone();
                caches.open(CACHE_STATIC_NAME).then((cache) => {
                  cache.put(event.request, clone);
                });
              }
              return networkRes;
            })
            .catch(() => new Response('', { status: 408, statusText: 'Asset Offline' }));
        })
      );
      return;
    }

    // STRATEGY D: Images & Icons -> Cache First with Dynamic Image Cache Store
    const isImage =
      event.request.destination === 'image' ||
      url.pathname.endsWith('.webp') ||
      url.pathname.endsWith('.png') ||
      url.pathname.endsWith('.jpg') ||
      url.pathname.endsWith('.jpeg') ||
      url.pathname.endsWith('.svg') ||
      url.pathname.endsWith('.ico');

    if (isImage) {
      event.respondWith(
        caches.match(event.request).then((cached) => {
          if (cached) return cached;

          return fetch(event.request)
            .then((networkRes) => {
              if (networkRes && networkRes.status === 200) {
                const clone = networkRes.clone();
                caches.open(CACHE_IMAGES_NAME).then((cache) => {
                  cache.put(event.request, clone);
                  trimCache(CACHE_IMAGES_NAME, MAX_IMAGE_ITEMS);
                });
              }
              return networkRes;
            })
            .catch(() => {
              // Return SVG / blank placeholder if completely offline
              return new Response('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><rect width="100" height="100" fill="#f1f5f9"/></svg>', {
                headers: { 'Content-Type': 'image/svg+xml' }
              });
            });
        })
      );
      return;
    }

    // STRATEGY E: Other Static Resources (manifest, json configs, fonts) -> Stale While Revalidate
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const fetchPromise = fetch(event.request)
          .then((networkRes) => {
            if (networkRes && networkRes.status === 200) {
              const clone = networkRes.clone();
              caches.open(CACHE_DYNAMIC_NAME).then((cache) => {
                cache.put(event.request, clone);
                trimCache(CACHE_DYNAMIC_NAME, MAX_DYNAMIC_ITEMS);
              });
            }
            return networkRes;
          })
          .catch(() => cached);

        return cached || fetchPromise;
      })
    );
  }
});
