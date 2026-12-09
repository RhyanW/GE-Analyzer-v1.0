/*
 * Service worker: makes the app installable and lets it open offline.
 *
 * - Pages: network first, so a new deploy shows up at once; the last copy when offline.
 * - Built files (assets/, hashed names, never change): cache first.
 * - Other files of the app (icons, manifest) and Google Fonts: cached copy at once,
 *   refreshed in the background.
 * - Price and player APIs are never cached here; the app keeps its own short-lived caches.
 *
 * It also shows price alert notifications for the page (Android only allows them from a
 * service worker) and focuses the app when one is tapped.
 */
const VERSION = 'v1';
const SHELL = `shell-${VERSION}`;
const ASSETS = `assets-${VERSION}`;
const FONTS = `fonts-${VERSION}`;
const KEEP = [SHELL, ASSETS, FONTS];
const MAX_ASSETS = 80;

const BASE = new URL('./', self.location.href).pathname;
const INDEX = BASE;

self.addEventListener('install', event => {
    event.waitUntil(caches.open(SHELL).then(cache => cache.add(INDEX)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        for (const key of await caches.keys()) if (!KEEP.includes(key)) await caches.delete(key);
        await self.clients.claim();
    })());
});

/** Keeps the assets cache from growing forever as deploys add new hashed files. */
const trim = async (cacheName, max) => {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    for (const req of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(req);
};

const networkFirst = async (request, cacheKey) => {
    const cache = await caches.open(SHELL);
    try {
        const response = await fetch(request);
        if (response.ok) cache.put(cacheKey, response.clone());
        return response;
    } catch (err) {
        const cached = await cache.match(cacheKey);
        if (cached) return cached;
        throw err;
    }
};

const cacheFirst = async (request, cacheName) => {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok) {
        await cache.put(request, response.clone());
        trim(cacheName, MAX_ASSETS);
    }
    return response;
};

const staleWhileRevalidate = async (request, cacheName) => {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(request);
    const fresh = fetch(request)
        .then(response => { if (response.ok || response.type === 'opaque') cache.put(request, response.clone()); return response; })
        .catch(() => cached);
    return cached || fresh;
};

self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);

    if (request.mode === 'navigate' && url.origin === self.location.origin) {
        event.respondWith(networkFirst(request, INDEX));
    } else if (url.origin === self.location.origin && url.pathname.startsWith(`${BASE}assets/`)) {
        event.respondWith(cacheFirst(request, ASSETS));
    } else if (url.origin === self.location.origin && url.pathname.startsWith(BASE) && !url.pathname.endsWith('/sw.js')) {
        event.respondWith(staleWhileRevalidate(request, SHELL));
    } else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
        event.respondWith(staleWhileRevalidate(request, FONTS));
    }
});

self.addEventListener('notificationclick', event => {
    event.notification.close();
    event.waitUntil((async () => {
        const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        const open = windows.find(w => new URL(w.url).pathname.startsWith(BASE));
        if (open) return open.focus();
        return self.clients.openWindow(BASE);
    })());
});
