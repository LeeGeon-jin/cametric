/* CAMetric Service Worker — Workbox CDN (PROMPT_SPEC §3.1) */
importScripts('https://storage.googleapis.com/workbox-cdn/releases/7.1.0/workbox-sw.js')

self.skipWaiting()
workbox.core.clientsClaim()

workbox.core.setCacheNameDetails({ prefix: 'cametric' })

// App shell
workbox.precaching.precacheAndRoute([
  { url: './index.html', revision: 'v5' },
  { url: './manifest.json', revision: 'v5' },
  { url: './css/styles.css', revision: 'v5' },
  { url: './i18n/bg.json', revision: 'v5' },
  { url: './i18n/cs.json', revision: 'v5' },
  { url: './i18n/da.json', revision: 'v5' },
  { url: './i18n/de.json', revision: 'v5' },
  { url: './i18n/el.json', revision: 'v5' },
  { url: './i18n/en.json', revision: 'v5' },
  { url: './i18n/es.json', revision: 'v5' },
  { url: './i18n/et.json', revision: 'v5' },
  { url: './i18n/fi.json', revision: 'v5' },
  { url: './i18n/fil.json', revision: 'v5' },
  { url: './i18n/fr.json', revision: 'v5' },
  { url: './i18n/ga.json', revision: 'v5' },
  { url: './i18n/hr.json', revision: 'v5' },
  { url: './i18n/hu.json', revision: 'v5' },
  { url: './i18n/id.json', revision: 'v5' },
  { url: './i18n/it.json', revision: 'v5' },
  { url: './i18n/ja.json', revision: 'v5' },
  { url: './i18n/km.json', revision: 'v5' },
  { url: './i18n/ko.json', revision: 'v5' },
  { url: './i18n/lt.json', revision: 'v5' },
  { url: './i18n/lv.json', revision: 'v5' },
  { url: './i18n/ms.json', revision: 'v5' },
  { url: './i18n/mt.json', revision: 'v5' },
  { url: './i18n/nl.json', revision: 'v5' },
  { url: './i18n/pl.json', revision: 'v5' },
  { url: './i18n/pt.json', revision: 'v5' },
  { url: './i18n/ro.json', revision: 'v5' },
  { url: './i18n/ru.json', revision: 'v5' },
  { url: './i18n/sk.json', revision: 'v5' },
  { url: './i18n/sl.json', revision: 'v5' },
  { url: './i18n/sv.json', revision: 'v5' },
  { url: './i18n/th.json', revision: 'v5' },
  { url: './i18n/vi.json', revision: 'v5' },
  { url: './i18n/zh-TW.json', revision: 'v5' },
  { url: './i18n/zh.json', revision: 'v5' },
  { url: './js/app.js', revision: 'v5' },
  { url: './js/camera.js', revision: 'v5' },
  { url: './js/ocr-worker.js', revision: 'v5' },
  { url: './js/engine.js', revision: 'v5' },
  { url: './js/storage.js', revision: 'v5' },
  { url: './assets/icons/icon-192x192.png', revision: 'v5' },
  { url: './assets/icons/icon-512x512.png', revision: 'v5' },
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
