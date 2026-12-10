/**
 * R20: every Playwright index.html test must mock GPS/IP — never use runtime geo/IP.
 */
export const DEFAULT_TEST_LOCATION = {
  lat: 40.7128,
  lng: -74.006,
  skipIp: true,
}

/** Inject mock location + stub getUserMedia before page scripts run. */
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
