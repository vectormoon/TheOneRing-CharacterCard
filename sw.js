const CACHE_VERSION = 'tor-sheet-v2.1.3-pwa2';
const REVALIDATE_TIMEOUT_MS = 10000;
const APP_SHELL_ASSETS = [
    './',
    './TheOneRing-CharacterCard.html',
    './manifest.webmanifest',
    './assets/css/styles.css',
    './assets/fonts/ringbearer.TTF',
    './assets/icons/favicon.svg',
    './assets/icons/icon-180.png',
    './assets/icons/icon-192.png',
    './assets/icons/icon-512.png',
    './assets/icons/icon-maskable-512.png',
    './assets/js/data/traits.js',
    './assets/js/data/cultures.js',
    './assets/js/data/callings.js',
    './assets/js/data/rewards.js',
    './assets/js/data/virtues.js',
    './assets/js/data/gear.js',
    './assets/js/data/skills.js',
    './assets/js/modules/core.js',
    './assets/js/modules/creation.js',
    './assets/js/modules/rewards-virtues.js',
    './assets/js/modules/gear.js',
    './assets/js/modules/portrait.js',
    './assets/js/modules/storage.js',
    './assets/js/modules/roster.js',
    './assets/js/modules/mobile-ui.js',
    './assets/js/main.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_VERSION)
            .then((cache) => Promise.allSettled(
                APP_SHELL_ASSETS.map((url) => cache.add(url).catch(() => null))
            ))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys
                    .filter((key) => key !== CACHE_VERSION)
                    .map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

function putInCache(req, res) {
    if (!res || !res.ok) return Promise.resolve();
    const copy = res.clone();
    return caches.open(CACHE_VERSION)
        .then((cache) => cache.put(req, copy))
        .catch(() => undefined);
}

function fallbackNavigateResponse(req) {
    if (req.mode !== 'navigate') return Promise.resolve(undefined);
    return caches.match('./')
        .then((cached) => cached || caches.match('./TheOneRing-CharacterCard.html'))
        .catch(() => undefined);
}

function findCachedResponse(req) {
    return caches.match(req).then((exact) => {
        if (exact) return exact;
        if (req.mode === 'navigate') {
            return caches.match(req, { ignoreSearch: true })
                .then((matched) => matched || fallbackNavigateResponse(req));
        }
        return undefined;
    });
}

function revalidateInBackground(req) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timerId = controller
        ? setTimeout(() => controller.abort(), REVALIDATE_TIMEOUT_MS)
        : null;

    return fetch(req, controller ? { signal: controller.signal } : undefined)
        .then((res) => putInCache(req, res))
        .catch(() => undefined)
        .finally(() => {
            if (timerId !== null) clearTimeout(timerId);
        });
}

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    if (url.origin !== self.location.origin || url.pathname.endsWith('/sw.js')) {
        return;
    }

    let resolveBackground;
    const backgroundDone = new Promise((resolve) => {
        resolveBackground = resolve;
    });
    event.waitUntil(backgroundDone);

    // Stale-while-revalidate for all same-origin assets so repeat visits open
    // immediately even on slow or interrupted networks, while refreshing in the background.
    const responsePromise = findCachedResponse(req)
        .catch(() => undefined)
        .then((cached) => {
            if (cached) {
                revalidateInBackground(req).finally(resolveBackground);
                return cached;
            }

            return fetch(req)
                .then((res) => {
                    putInCache(req, res).finally(resolveBackground);
                    return res;
                })
                .catch((err) => fallbackNavigateResponse(req).then((fallback) => {
                    resolveBackground();
                    if (fallback) return fallback;
                    throw err;
                }));
        });

    event.respondWith(responsePromise);
});
