const CACHE_VERSION = 'tor-sheet-v2.1.2-pwa1';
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
    './assets/js/modules/king-of-men.js',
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

function isStaticAsset(pathname) {
    return /\.(?:ttf|woff2?|png|svg|ico|webp)$/i.test(pathname);
}

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    if (url.origin !== self.location.origin) {
        return;
    }

    if (isStaticAsset(url.pathname)) {
        event.respondWith(
            caches.match(req).then((cached) => {
                const networkFetch = fetch(req)
                    .then((res) => {
                        if (res && res.ok) {
                            const copy = res.clone();
                            caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
                        }
                        return res;
                    })
                    .catch(() => cached);
                return cached || networkFetch;
            })
        );
        return;
    }

    // Network-first for HTML/CSS/JS so deploys take effect immediately while staying offline-capable
    event.respondWith(
        fetch(req)
            .then((res) => {
                if (res && res.ok) {
                    const copy = res.clone();
                    caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
                }
                return res;
            })
            .catch(() => caches.match(req).then((cached) => {
                if (cached) return cached;
                if (req.mode === 'navigate') {
                    return caches.match('./') || caches.match('./TheOneRing-CharacterCard.html');
                }
                return undefined;
            }))
    );
});
