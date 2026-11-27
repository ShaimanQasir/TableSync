/*
 * TableSync service worker: makes the app open and work without a connection.
 *
 * What it caches
 *   pages-<version>  the HTML of each screen (network first, so an online visit always gets the latest)
 *   assets           hashed build files under /_next/static (they never change, so cache first) and icons
 *   images           dish photos (cache first; a new photo always gets a new address)
 * What it never touches: the API (/v1, except dish photos), the realtime socket, and anything not a GET.
 * Data such as the menu is saved by the app itself (see src/lib/query-client.ts), so cached HTML never holds stale data.
 *
 * Versioning: the page registers /sw.js?v=<build id>. A new build means a new worker; it waits until the app asks it to take
 * over (the "new version" prompt), so a page is never switched to new code in the middle of an action.
 */
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const PAGES = `pages-${VERSION}`;
const ASSETS = 'assets';
const IMAGES = 'images';
const KNOWN = [PAGES, ASSETS, IMAGES];

/** Screens anyone may open, saved at install. Guest and staff screens are saved once someone sits down or signs in (WARM). */
const PUBLIC_PAGES = ['/', '/offline', '/scan', '/start'];
const OFFLINE_PAGE = '/offline';
/** Above these counts the oldest entries are dropped (assets of old builds, photos of old dishes). */
const LIMITS = { [ASSETS]: 600, [IMAGES]: 150 };
/** How long a page request may take before a saved copy is shown instead (slow venue Wi-Fi). */
const NETWORK_TIMEOUT_MS = 4000;

const isAsset = (url) => url.pathname.startsWith('/_next/static/') || /^\/(icon|apple-icon)(\/|$)|^\/manifest\.webmanifest$|^\/favicon\.ico$/.test(url.pathname);
const isPhoto = (url) => url.pathname.startsWith('/v1/public/dish-photos/') || url.hostname === 'res.cloudinary.com';

/** Keeps the newest `limit` entries; Cache Storage lists keys in insertion order. */
async function trim(cacheName) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  const extra = keys.length - LIMITS[cacheName];
  for (let i = 0; i < extra; i += 1) await cache.delete(keys[i]);
}

/** A page is saved only when it really is that page: a redirect (the sign-in check) or an error is never stored under its address. */
const savable = (response) => response.ok && !response.redirected && response.type === 'basic';

/** Saves one page and every build file it references, so the screen opens offline even if it was never visited. */
async function warmPage(path) {
  const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store' });
  if (!savable(response)) return;
  const html = await response.clone().text();
  await (await caches.open(PAGES)).put(path, response);
  const assets = await caches.open(ASSETS);
  const files = new Set(html.match(/\/_next\/static\/[^"'\s\\)]+/g) || []);
  await Promise.allSettled(
    [...files].map(async (file) => {
      if (await assets.match(file)) return;
      const asset = await fetch(file);
      if (asset.ok) await assets.put(file, asset);
    }),
  );
}

const warm = (paths) => Promise.allSettled(paths.map(warmPage)).then(() => trim(ASSETS));

self.addEventListener('install', (event) => {
  // The offline page must be saved, or the worker is useless; the rest is best effort.
  event.waitUntil(warmPage(OFFLINE_PAGE).then(() => warm(PUBLIC_PAGES)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (!KNOWN.includes(name)) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  const message = event.data || {};
  if (message.type === 'SKIP_WAITING') self.skipWaiting();
  if (message.type === 'WARM' && Array.isArray(message.paths)) {
    const paths = message.paths.filter((p) => typeof p === 'string' && p.startsWith('/') && !p.startsWith('//'));
    event.waitUntil(warm(paths));
  }
});

async function page(request) {
  const url = new URL(request.url);
  const key = url.pathname;
  const cache = await caches.open(PAGES);
  const network = fetch(request).then(async (response) => {
    if (savable(response)) await cache.put(key, response.clone());
    return response;
  });
  const saved = await cache.match(key);
  if (!saved) {
    try {
      return await network;
    } catch {
      return (await cache.match(OFFLINE_PAGE)) || Response.error();
    }
  }
  // With a saved copy, a slow or absent network falls back to it; the network answer still refreshes the cache.
  const timeout = new Promise((resolve) => setTimeout(() => resolve(saved), NETWORK_TIMEOUT_MS));
  return Promise.race([network.catch(() => saved), timeout]);
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  // Cross-site photos arrive opaque (status 0); they still display, so keep them too.
  if (response.ok || response.type === 'opaque') {
    await cache.put(request, response.clone());
    void trim(cacheName);
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (isPhoto(url)) return event.respondWith(cacheFirst(request, IMAGES));
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') return event.respondWith(page(request));
  if (isAsset(url)) return event.respondWith(cacheFirst(request, ASSETS));
  // Everything else (API, socket, in-app navigation data) goes straight to the network as if there were no worker.
});
