/**
 * R20: every Playwright index.html test must mock GPS/IP — never use runtime geo/IP.
 */
export const DEFAULT_TEST_LOCATION = {
  lat: 40.7128,
  lng: -74.006,
  skipIp: true,
}

/**
 * Inject mock location before page scripts run.
 * By default stubs getUserMedia with a blank canvas captureStream (legacy shutter tests).
 * R27+: pass `useBrowserFakeVideo: true` so Chromium `--use-file-for-fake-video-capture`
 * can supply the camera — do NOT rewrite video.srcObject / #focalBox.
 */
export async function installTestLocation(page, hooks = DEFAULT_TEST_LOCATION) {
  await page.addInitScript((h) => {
    window.__cametricRegionHooks = {
      lat: h.lat,
      lng: h.lng,
      skipIp: h.skipIp !== false,
      skipGps: !!h.skipGps,
      ipCountry: h.ipCountry || undefined,
      ignoreOffline: !!h.ignoreOffline,
      gpsResult: h.gpsResult,
      ipResult: h.ipResult,
    }
    // Browser-level fake camera (Chromium --use-file-for-fake-video-capture)
    if (h.useBrowserFakeVideo) return
    navigator.mediaDevices = {
      getUserMedia: async () => {
        const c = document.createElement('canvas')
        c.width = 640
        c.height = 480
        return c.captureStream(1)
      },
    }
  }, hooks)
}
