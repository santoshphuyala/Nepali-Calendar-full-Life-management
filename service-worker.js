/**
 * SERVICE WORKER v2.1 - ERROR TOLERANT
 * Handles missing files gracefully
 */

const CACHE_NAME = 'nepali-calendar-v2.18';

// Files to cache (relative paths)
const urlsToCache = [
    './',
    './index.html',
    './style.css?v=2.18',
    './app.js',
    './db.js',
    './conversion.js',
    './nepali-date-picker.js',
    './date-tools.js',
    './calendar-sync.js',
    './vendor/chart.umd.min.js',
    './vendor/xlsx.full.min.js',
    './charts.js',
    './budget.js',
    './insurance.js',
    './vehicle.js',
    './subscription.js',
    './notification.js',
    './medicine-tracker.js',
    './debug.js',
    './utils.js',
    './custom.js',
    './import-export.js',
    './json-export.js',
    './json-export.css',
    './manifest.json'
];

// Install event - cache files
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => {
                // Cache files one by one to avoid failure on missing files
                return Promise.allSettled(
                    urlsToCache.map(url => 
                        cache.add(url).catch(err => {
                            // Silently ignore missing files
                        })
                    )
                );
            })
            .then(() => {
                return self.skipWaiting();
            })
            .catch((error) => {
                console.error('Service Worker installation failed:', error);
            })
    );
});

// Activate event - clean old caches
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((cacheName) => {
                    if (cacheName !== CACHE_NAME) {
                        return caches.delete(cacheName);
                    }
                })
            );
        })
        .then(() => {
            return self.clients.claim();
        })
    );
});

// Prefer fresh same-origin resources, while retaining an offline copy.
self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET' || !request.url.startsWith('http')) return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    event.respondWith(
        fetch(request).then(response => {
            if (response.ok) {
                const copy = response.clone();
                event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(request, copy)));
            }
            return response;
        }).catch(async () => {
            const cached = await caches.match(request);
            if (cached) return cached;
            if (request.mode === 'navigate') return (await caches.match('./index.html')) || Response.error();
            return Response.error();
        })
    );
});
