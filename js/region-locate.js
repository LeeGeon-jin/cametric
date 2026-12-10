/**
 * Round 19 region: GPS → free IP → language/timezone.
 * Offline packed simplified US/CA/UK boundaries; free IP country only (no paid APIs).
 */

/** Free IP country endpoints (CORS, no API key). First success wins. */
export const FREE_IP_COUNTRY_ENDPOINTS = [
  {
    id: 'geojs',
    url: 'https://get.geojs.io/v1/ip/country.json',
    parse: (data) => String(data?.country || data?.country_code || '').toUpperCase(),
  },
  {
    id: 'ipwho',
    url: 'https://ipwho.is/',
    parse: (data) => {
      if (data && data.success === false) return ''
      return String(data?.country_code || '').toUpperCase()
    },
  },
]

const GPS_TIMEOUT_MS = 8000
const IP_TIMEOUT_MS = 4500

/**
 * Map ISO-ish country codes to CAMetric region buckets.
 * @returns {'US'|'CA'|'UK'|'OTHER'}
 */
export function mapCountryToRegion(country) {
  const c = String(country || '')
    .toUpperCase()
    .trim()
  if (!c) return 'OTHER'
  if (c === 'US' || c === 'USA' || c === 'UM') return 'US'
  if (c === 'CA' || c === 'CAN') return 'CA'
  if (c === 'GB' || c === 'UK' || c === 'GG' || c === 'JE' || c === 'IM') return 'UK'
  return 'OTHER'
}

/**
 * Offline packed simplified boundaries (coarse boxes + border overrides).
 * Not cadastral — good enough for US/CA/UK vs elsewhere region policy.
 */
export function countryFromLatLng(lat, lng) {
  const la = Number(lat)
  const lo = Number(lng)
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return 'OTHER'

  // United Kingdom (incl. NI) + nearby crown dependencies boxes
  if (la >= 49.8 && la <= 60.95 && lo >= -8.75 && lo <= 1.9) return 'UK'
  if (la >= 49.1 && la <= 49.55 && lo >= -2.7 && lo <= -1.9) return 'UK' // Jersey
  if (la >= 49.35 && la <= 49.55 && lo >= -2.65 && lo <= -2.45) return 'UK' // Guernsey-ish
  if (la >= 54.0 && la <= 54.5 && lo >= -4.9 && lo <= -4.2) return 'UK' // Isle of Man

  // Hawaii
  if (la >= 18.85 && la <= 22.35 && lo >= -160.35 && lo <= -154.7) return 'US'
  // Alaska (incl. Aleutians west of -180 handled via wrap)
  if (la >= 51.0 && la <= 71.5 && lo >= -179.5 && lo <= -129.0) return 'US'
  if (la >= 51.0 && la <= 55.5 && lo >= 170.0 && lo <= 180.0) return 'US'

  // Southern Canada bites that sit inside contiguous-US latitude band
  if (inCanadaSouthernBite(la, lo)) return 'CA'

  // North of ~49th parallel (Pacific → Atlantic): Canada before contiguous-US box
  // (Vancouver 49.28 must not fall into US 49.45 cap). Alaska already returned US.
  if (la >= 49.0 && la <= 83.2 && lo >= -141.1 && lo <= -52.0) return 'CA'

  // Contiguous US (rough; Canada bites + ≥49° already handled)
  if (la >= 24.4 && la < 49.0 && lo >= -124.85 && lo <= -66.9) return 'US'

  // Broader Canada leftovers (e.g. Atlantic islands slightly south of 49)
  if (la >= 41.6 && la <= 83.2 && lo >= -141.1 && lo <= -52.0) return 'CA'

  return 'OTHER'
}

function inCanadaSouthernBite(la, lo) {
  // Vancouver / Lower Mainland / Island south of 49
  if (la >= 48.2 && la < 49.05 && lo >= -125.5 && lo <= -122.2) return true
  // Point Roberts is US — tiny notch; ignore at this resolution
  // Windsor / Niagara / southern Ontario
  if (la >= 41.65 && la < 43.9 && lo >= -83.2 && lo <= -78.85) return true
  // Montreal / Ottawa corridor edge south of 45.5 already mostly north of US boxes
  if (la >= 45.0 && la < 45.1 && lo >= -74.6 && lo <= -73.0) return true
  return false
}

/**
 * Locale / timezone fallback (no GPS, no IP). Returns US|CA|UK|OTHER.
 * Unlike legacy inferRegionPreset, does NOT default non-USCAUK locales to US.
 */
export function regionFromLocaleTz({ lang = '', languages = null, timeZone = '' } = {}) {
  const langList = []
  if (Array.isArray(languages)) langList.push(...languages)
  if (lang) langList.push(lang)
  for (const raw of langList) {
    const l = String(raw || '')
      .toLowerCase()
      .replace(/_/g, '-')
    if (!l) continue
    if (l === 'en-gb' || l.startsWith('en-gb') || l === 'en-uk' || l.startsWith('en-uk') || l.endsWith('-gb'))
      return 'UK'
    if (l === 'en-ca' || l.startsWith('en-ca') || l.startsWith('fr-ca') || l.endsWith('-ca')) return 'CA'
    if (l === 'en-us' || l.startsWith('en-us') || l.endsWith('-us')) return 'US'
  }

  const tz =
    String(timeZone || '') ||
    (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone || '' : '')
  if (/London|Edinburgh|Dublin|Isle_of_Man|Jersey|Guernsey/i.test(tz)) return 'UK'
  if (
    /Toronto|Vancouver|Montreal|Edmonton|Winnipeg|Halifax|America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina)/i.test(
      tz,
    )
  ) {
    return 'CA'
  }
  if (
    /New_York|Chicago|Los_Angeles|Denver|Phoenix|America\/(New_York|Chicago|Los_Angeles|Denver|Phoenix|Detroit|Indiana|Kentucky|Boise|Anchorage|Honolulu|Juneau|Adak)/i.test(
      tz,
    )
  ) {
    return 'US'
  }
  return 'OTHER'
}

function withTimeout(promise, ms, label = 'timeout') {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(label)), ms)
    Promise.resolve(promise).then(
      (v) => {
        clearTimeout(t)
        resolve(v)
      },
      (e) => {
        clearTimeout(t)
        reject(e)
      },
    )
  })
}

/**
 * Browser geolocation → country/region. Never invents on error.
 * @param {object} [opts]
 * @param {Geolocation} [opts.geolocation]
 * @param {number} [opts.timeoutMs]
 */
export async function detectGpsRegion(opts = {}) {
  const geo =
    opts.geolocation ||
    (typeof navigator !== 'undefined' ? navigator.geolocation : null)
  if (!geo || typeof geo.getCurrentPosition !== 'function') {
    return { ok: false, reason: 'unsupported', region: null, country: null }
  }
  try {
    const pos = await withTimeout(
      new Promise((resolve, reject) => {
        geo.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          maximumAge: 600000,
          timeout: opts.timeoutMs || GPS_TIMEOUT_MS,
        })
      }),
      (opts.timeoutMs || GPS_TIMEOUT_MS) + 500,
      'gps_timeout',
    )
    const lat = pos?.coords?.latitude
    const lng = pos?.coords?.longitude
    const region = countryFromLatLng(lat, lng)
    return {
      ok: true,
      source: 'gps',
      region,
      country: region === 'OTHER' ? null : region,
      lat,
      lng,
    }
  } catch (err) {
    const code = err && typeof err.code === 'number' ? err.code : null
    const reason =
      code === 1 ? 'denied' : code === 2 ? 'unavailable' : code === 3 ? 'timeout' : String(err?.message || err || 'gps_fail')
    return { ok: false, reason, region: null, country: null }
  }
}

/**
 * Free IP country lookup (no paid IP / no API key).
 * Inject `fetchImpl` / `endpoints` in tests.
 */
export async function detectIpCountry(opts = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false && !opts.ignoreOffline) {
    return { ok: false, reason: 'offline', region: null, country: null }
  }
  const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null)
  if (!fetchImpl) return { ok: false, reason: 'no_fetch', region: null, country: null }
  const endpoints = opts.endpoints || FREE_IP_COUNTRY_ENDPOINTS
  const timeoutMs = opts.timeoutMs || IP_TIMEOUT_MS
  for (const ep of endpoints) {
    try {
      const res = await withTimeout(fetchImpl(ep.url, { method: 'GET', credentials: 'omit' }), timeoutMs, 'ip_timeout')
      if (!res || !res.ok) continue
      const data = await res.json()
      const iso = ep.parse(data)
      if (!iso || iso.length < 2) continue
      const region = mapCountryToRegion(iso)
      return { ok: true, source: 'ip', provider: ep.id, country: iso, region }
    } catch {
      /* try next */
    }
  }
  return { ok: false, reason: 'ip_fail', region: null, country: null }
}

/**
 * Full cascade: manual → GPS → free IP → language/TZ.
 * Manual locks (non-AUTO) win. Text £/C$ hints only on locale fallback.
 */
export async function resolveAutoRegion(options = {}) {
  const manual = String(options.manualSrc || 'AUTO').toUpperCase()
  if (manual && manual !== 'AUTO') {
    let region = 'OTHER'
    if (manual === 'UK' || manual === 'GB' || manual === 'GBP') region = 'UK'
    else if (manual === 'CA' || manual === 'CAD') region = 'CA'
    else if (manual === 'US' || manual === 'USD') region = 'US'
    return { region, source: 'manual', country: region === 'OTHER' ? null : region }
  }

  // Optional pre-resolved GPS (tests / inject)
  if (options.gpsResult?.ok && options.gpsResult.region) {
    return {
      region: options.gpsResult.region,
      source: 'gps',
      country: options.gpsResult.country || options.gpsResult.region,
    }
  }
  if (options.skipGps) {
    /* fall through */
  } else if (options.lat != null && options.lng != null) {
    const country = countryFromLatLng(options.lat, options.lng)
    return { region: country, source: 'gps', country }
  } else {
    const gps = await detectGpsRegion(options)
    if (gps.ok && gps.region) {
      return { region: gps.region, source: 'gps', country: gps.country, lat: gps.lat, lng: gps.lng }
    }
  }

  if (options.ipCountry) {
    const region = mapCountryToRegion(options.ipCountry)
    return { region, source: 'ip', country: String(options.ipCountry).toUpperCase() }
  }
  if (options.ipResult?.ok && options.ipResult.region) {
    return {
      region: options.ipResult.region,
      source: 'ip',
      country: options.ipResult.country,
      provider: options.ipResult.provider,
    }
  }
  if (!options.skipIp) {
    const ip = await detectIpCountry(options)
    if (ip.ok && ip.region) {
      return { region: ip.region, source: 'ip', country: ip.country, provider: ip.provider }
    }
  }

  // Locale / TZ (+ optional text £/C$ when caller passes text)
  const text = String(options.text || '')
  if (/£|\bGBP\b/i.test(text)) return { region: 'UK', source: 'locale_text', country: 'UK' }
  if (/C\$|CA\$|\bCAD\b|\bCanada\b/i.test(text)) return { region: 'CA', source: 'locale_text', country: 'CA' }
  const localeRegion = regionFromLocaleTz({
    lang: options.lang,
    languages: options.languages,
    timeZone: options.timeZone,
  })
  return { region: localeRegion, source: 'locale', country: localeRegion === 'OTHER' ? null : localeRegion }
}

/** Sync helper for engine: locationRegion wins over lang/tz when set. */
export function effectiveLocationRegion(options = {}) {
  const loc = String(options.locationRegion || options.geoRegion || '').toUpperCase()
  if (loc === 'US' || loc === 'UK' || loc === 'CA' || loc === 'GB') return loc === 'GB' ? 'UK' : loc
  if (loc === 'OTHER' || loc === 'OUTSIDE') return 'OTHER'
  return null
}
