/* CAMetric Service Worker — Workbox CDN (PROMPT_SPEC §3.1) */
importScripts('https://storage.googleapis.com/workbox-cdn/releases/7.1.0/workbox-sw.js')

self.skipWaiting()
workbox.core.clientsClaim()

workbox.core.setCacheNameDetails({ prefix: 'cametric' })

// App shell
workbox.precaching.precacheAndRoute([
  { url: './index.html', revision: 'v2' },
  { url: './manifest.json', revision: 'v2' },
  { url: './css/styles.css', revision: 'v2' },
  { url: './js/app.js', revision: 'v2' },
  { url: './js/camera.js', revision: 'v2' },
  { url: './js/ocr-worker.js', revision: 'v2' },
  { url: './js/engine.js', revision: 'v2' },
  { url: './js/storage.js', revision: 'v2' },
  { url: './i18n/zh.json', revision: 'v2' },
  { url: './i18n/en.json', revision: 'v2' },
  { url: './i18n/ja.json', revision: 'v2' },
  { url: './i18n/es.json', revision: 'v2' },
  { url: './assets/icons/icon-192x192.png', revision: 'v2' },
  { url: './assets/icons/icon-512x512.png', revision: 'v2' },
])

// Strategy 1: Cache First — models, CSS/JS, icons
workbox.routing.registerRoute(
  ({ url }) =>
    url.pathname.includes('/assets/models/') ||
    url.pathname.endsWith('.traineddata') ||
    url.pathname.endsWith('.traineddata.gz'),
  new workbox.strategies.CacheFirst({
    cacheName: 'cametric-models',
    plugins: [
      new workbox.expiration.ExpirationPlugin({
        maxEntries: 8,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
    ],
  }),
)

workbox.routing.registerRoute(
  ({ url }) =>
    url.pathname.includes('/css/') ||
    url.pathname.includes('/js/') ||
    url.pathname.includes('/assets/icons/') ||
    url.pathname.includes('/i18n/'),
  new workbox.strategies.CacheFirst({
    cacheName: 'cametric-static',
    plugins: [
      new workbox.expiration.ExpirationPlugin({
        maxEntries: 64,
        maxAgeSeconds: 60 * 60 * 24 * 30,
      }),
    ],
  }),
)

// CDN libs used by the shell (Tesseract / Tailwind) — cache first after first hit
workbox.routing.registerRoute(
  ({ url }) =>
    url.hostname.includes('cdn.jsdelivr.net') ||
    url.hostname.includes('cdn.tailwindcss.com') ||
    url.hostname.includes('storage.googleapis.com'),
  new workbox.strategies.CacheFirst({
    cacheName: 'cametric-cdn',
    plugins: [
      new workbox.expiration.ExpirationPlugin({
        maxEntries: 32,
        maxAgeSeconds: 60 * 60 * 24 * 30,
      }),
    ],
  }),
)

// Strategy 2: Network First + cache fallback — FX API (open.er-api.com / er-api)
workbox.routing.registerRoute(
  ({ url }) =>
    url.hostname.includes('open.er-api.com') ||
    url.hostname.includes('er-api.com'),
  new workbox.strategies.NetworkFirst({
    cacheName: 'cametric-fx',
    networkTimeoutSeconds: 4,
    plugins: [
      new workbox.expiration.ExpirationPlugin({
        maxEntries: 8,
        maxAgeSeconds: 60 * 60 * 24 * 7,
      }),
      new workbox.cacheableResponse.CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  }),
)

// Navigation fallback to app shell
workbox.routing.setDefaultHandler(new workbox.strategies.NetworkFirst({ cacheName: 'cametric-default' }))
workbox.routing.setCatchHandler(async ({ event }) => {
  if (event.request.destination === 'document') {
    return caches.match('./index.html')
  }
  return Response.error()
})
