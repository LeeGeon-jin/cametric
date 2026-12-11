/* CAMetric Service Worker — self-hosted Workbox (no CDN) */
importScripts('./vendor/workbox/workbox-sw.js')
workbox.setConfig({ modulePathPrefix: './vendor/workbox/' })

self.skipWaiting()
workbox.core.clientsClaim()

workbox.core.setCacheNameDetails({ prefix: 'cametric' })

const REV = 'v2.2.0-b6d1d616'

// App shell + offline OCR model + local vendor libs
workbox.precaching.precacheAndRoute([
  { url: './index.html', revision: REV },
  { url: './manifest.json', revision: REV },
  { url: './css/styles.css', revision: REV },
  { url: './css/tailwind.css', revision: REV },
  { url: './i18n/bg.json', revision: REV },
  { url: './i18n/cs.json', revision: REV },
  { url: './i18n/da.json', revision: REV },
  { url: './i18n/de.json', revision: REV },
  { url: './i18n/el.json', revision: REV },
  { url: './i18n/en.json', revision: REV },
  { url: './i18n/es.json', revision: REV },
  { url: './i18n/et.json', revision: REV },
  { url: './i18n/fi.json', revision: REV },
  { url: './i18n/fil.json', revision: REV },
  { url: './i18n/fr.json', revision: REV },
  { url: './i18n/ga.json', revision: REV },
  { url: './i18n/hr.json', revision: REV },
  { url: './i18n/hu.json', revision: REV },
  { url: './i18n/id.json', revision: REV },
  { url: './i18n/it.json', revision: REV },
  { url: './i18n/ja.json', revision: REV },
  { url: './i18n/km.json', revision: REV },
  { url: './i18n/ko.json', revision: REV },
  { url: './i18n/lt.json', revision: REV },
  { url: './i18n/lv.json', revision: REV },
  { url: './i18n/ms.json', revision: REV },
  { url: './i18n/mt.json', revision: REV },
  { url: './i18n/nl.json', revision: REV },
  { url: './i18n/pl.json', revision: REV },
  { url: './i18n/pt.json', revision: REV },
  { url: './i18n/ro.json', revision: REV },
  { url: './i18n/ru.json', revision: REV },
  { url: './i18n/sk.json', revision: REV },
  { url: './i18n/sl.json', revision: REV },
  { url: './i18n/sv.json', revision: REV },
  { url: './i18n/th.json', revision: REV },
  { url: './i18n/vi.json', revision: REV },
  { url: './i18n/zh-TW.json', revision: REV },
  { url: './i18n/zh.json', revision: REV },
  { url: './js/app.js', revision: REV },
  { url: './js/camera.js', revision: REV },
  { url: './js/ocr-worker.js', revision: REV },
  { url: './js/ocr-normalize.js', revision: REV },
  { url: './js/engine.js', revision: REV },
  { url: './js/currencies.js', revision: REV },
  { url: './js/currency-guards.js', revision: REV },
  { url: './js/app-engine-options.js', revision: REV },
  { url: './js/fx-status.js', revision: REV },
  { url: './js/region-unit-matrix.js', revision: REV },
  { url: './js/region-locate.js', revision: REV },
  { url: './js/region-polygons.js', revision: REV },
  { url: './js/region-polygons-data.js', revision: REV },
  { url: './js/region-territories.js', revision: REV },
  { url: './js/sign-layout.js', revision: REV },
  { url: './js/ca-imperial.js', revision: REV },
  { url: './js/storage.js', revision: REV },
  { url: './assets/icons/icon-192x192.png', revision: REV },
  { url: './assets/icons/icon-512x512.png', revision: REV },
  // Precache OCR model on SW install (offline-first)
  { url: './assets/models/eng.traineddata.gz', revision: REV },
  { url: './vendor/workbox/workbox-sw.js', revision: REV },
  { url: './vendor/workbox/workbox-core.prod.js', revision: REV },
  { url: './vendor/workbox/workbox-precaching.prod.js', revision: REV },
  { url: './vendor/workbox/workbox-routing.prod.js', revision: REV },
  { url: './vendor/workbox/workbox-strategies.prod.js', revision: REV },
  { url: './vendor/workbox/workbox-expiration.prod.js', revision: REV },
  { url: './vendor/workbox/workbox-cacheable-response.prod.js', revision: REV },
  { url: './vendor/tesseract/tesseract.min.js', revision: REV },
  { url: './vendor/tesseract/worker.min.js', revision: REV },
  { url: './vendor/tesseract/tesseract-core-lstm.js', revision: REV },
  { url: './vendor/tesseract/tesseract-core-lstm.wasm', revision: REV },
  { url: './vendor/tesseract/tesseract-core-lstm.wasm.js', revision: REV },
  { url: './vendor/tesseract/tesseract-core-simd-lstm.js', revision: REV },
  { url: './vendor/tesseract/tesseract-core-simd-lstm.wasm', revision: REV },
  { url: './vendor/tesseract/tesseract-core-simd-lstm.wasm.js', revision: REV },
])

// Strategy 1: Cache First — models, CSS/JS, icons, local vendor
workbox.routing.registerRoute(
  ({ url }) =>
    url.pathname.includes('/assets/models/') ||
    url.pathname.includes('/assets/ca-imperial/') ||
    url.pathname.endsWith('.traineddata') ||
    url.pathname.endsWith('.traineddata.gz') ||
    url.pathname.endsWith('.onnx') ||
    url.pathname.endsWith('.wasm') ||
    url.pathname.endsWith('.wasm.gz') ||
    url.pathname.includes('/vendor/'),
  new workbox.strategies.CacheFirst({
    cacheName: 'cametric-models',
    plugins: [
      new workbox.expiration.ExpirationPlugin({
        maxEntries: 48,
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

// Local CSS/vendor already covered; no Tailwind CDN dependency.

// Strategy 2: Network First + cache fallback — FX API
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

workbox.routing.setDefaultHandler(
  new workbox.strategies.NetworkFirst({ cacheName: 'cametric-default' }),
)
workbox.routing.setCatchHandler(async ({ event }) => {
  if (event.request.destination === 'document') {
    return caches.match('./index.html')
  }
  return Response.error()
})
