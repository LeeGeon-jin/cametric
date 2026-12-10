/**
 * Round 19/20 region: GPS → free IP → language/timezone.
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

/** Named city / border overrides (R20) — checked before coarse boxes. */
const REGION_POINT_BOXES = [
  // US (must not fall into CA / Mexico boxes)
  { id: 'detroit', lat: [42.2, 42.5], lng: [-83.35, -82.85], region: 'US' },
  { id: 'bellingham', lat: [48.65, 48.9], lng: [-122.6, -122.25], region: 'US' },
  { id: 'niagara-falls-ny', lat: [43.05, 43.15], lng: [-79.08, -78.95], region: 'US' },
  { id: 'erie-pa', lat: [41.95, 42.25], lng: [-80.25, -79.9], region: 'US' },
  // CA cities south of 49
  { id: 'montreal', lat: [45.35, 45.7], lng: [-74.05, -73.4], region: 'CA' },
  { id: 'ottawa', lat: [45.25, 45.55], lng: [-76.05, -75.45], region: 'CA' },
  { id: 'quebec-city', lat: [46.7, 46.95], lng: [-71.45, -71.1], region: 'CA' },
  // Outside (Ireland / FR / MX / Bahamas) — must not be UK/US
  { id: 'dublin', lat: [53.2, 53.5], lng: [-6.5, -6.0], region: 'OTHER' },
  { id: 'cork', lat: [51.8, 52.05], lng: [-8.65, -8.3], region: 'OTHER' },
  { id: 'calais', lat: [50.9, 51.05], lng: [1.7, 2.05], region: 'OTHER' },
  { id: 'monterrey', lat: [25.5, 25.9], lng: [-100.55, -100.1], region: 'OTHER' },
  { id: 'tijuana', lat: [32.4, 32.6], lng: [-117.2, -116.85], region: 'OTHER' },
  { id: 'nassau', lat: [24.95, 25.15], lng: [-77.5, -77.2], region: 'OTHER' },
]

function inBox(la, lo, box) {
  return la >= box.lat[0] && la <= box.lat[1] && lo >= box.lng[0] && lo <= box.lng[1]
}

function regionFromPointBoxes(la, lo) {
  for (const box of REGION_POINT_BOXES) {
    if (inBox(la, lo, box)) return box.region
  }
  return null
}

/** Republic of Ireland (excl. NI). */
function inRepublicOfIreland(la, lo) {
  if (la < 51.2 || la > 55.45 || lo < -10.7 || lo > -5.85) return false
  // Northern Ireland stays UK
  if (la >= 54.0 && la <= 55.35 && lo >= -8.25 && lo <= -5.4) return false
  return true
}

/** Northern France / Channel ports (Calais…) — not UK. */
function inChannelFrance(la, lo) {
  return la >= 50.6 && la <= 51.15 && lo >= 1.55 && lo <= 2.6
}

/** Mexico + Baja (excl. US border towns already overridden). */
function inMexico(la, lo) {
  // Baja California
  if (la >= 22.5 && la < 32.72 && lo >= -117.4 && lo <= -109.0) return true
  // Mainland MX north (Monterrey etc.) — keep south Texas out via point overrides / lat
  if (la >= 14.5 && la < 32.0 && lo >= -109.0 && lo <= -86.7) {
    // Rough US south Texas keep-out
    if (la >= 25.8 && lo >= -106.6 && lo <= -93.4) return false
    return true
  }
  // Tijuana fringe already handled by point box; catch rest south of San Diego
  if (la >= 32.0 && la < 32.72 && lo >= -117.4 && lo <= -116.5) return true
  return false
}

/** Bahamas / Caribbean fringe inside loose US box. */
function inBahamas(la, lo) {
  return la >= 20.5 && la <= 27.5 && lo >= -80.5 && lo <= -72.5
}

/**
 * Offline packed simplified boundaries (coarse boxes + border overrides).
 * R20: city-accurate for Detroit/Bellingham/Niagara NY/Erie, Montreal/Ottawa/Quebec,
 * Dublin/Cork/Calais/Monterrey/Tijuana/Nassau.
 */
export function countryFromLatLng(lat, lng) {
  const la = Number(lat)
  const lo = Number(lng)
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return 'OTHER'

  const pinned = regionFromPointBoxes(la, lo)
  if (pinned) return pinned

  if (inRepublicOfIreland(la, lo)) return 'OTHER'
  if (inChannelFrance(la, lo)) return 'OTHER'
  if (inMexico(la, lo)) return 'OTHER'
  if (inBahamas(la, lo)) return 'OTHER'

  // United Kingdom: Great Britain + NI (+ crown deps). Ireland/Calais already excluded.
  if (inGreatBritain(la, lo) || inNorthernIreland(la, lo)) return 'UK'
  if (la >= 49.1 && la <= 49.55 && lo >= -2.7 && lo <= -1.9) return 'UK' // Jersey
  if (la >= 49.35 && la <= 49.55 && lo >= -2.65 && lo <= -2.45) return 'UK' // Guernsey-ish
  if (la >= 54.0 && la <= 54.5 && lo >= -4.9 && lo <= -4.2) return 'UK' // Isle of Man

  // Hawaii
  if (la >= 18.85 && la <= 22.35 && lo >= -160.35 && lo <= -154.7) return 'US'
  // Alaska
  if (la >= 51.0 && la <= 71.5 && lo >= -179.5 && lo <= -129.0) return 'US'
  if (la >= 51.0 && la <= 55.5 && lo >= 170.0 && lo <= 180.0) return 'US'

  // Southern Canada bites (exclude US cities via point boxes above)
  if (inCanadaSouthernBite(la, lo)) return 'CA'

  // North of ~49th parallel → Canada (Alaska already returned US)
  if (la >= 49.0 && la <= 83.2 && lo >= -141.1 && lo <= -52.0) return 'CA'

  // Eastern Canada south of 49 (QC/ON/Atlantic) — US Great Lakes south shore excluded
  if (la >= 41.7 && la < 49.0 && lo >= -84.5 && lo <= -52.0) {
    if (inUsGreatLakesSouthShore(la, lo)) {
      /* fall through to US */
    } else {
      return 'CA'
    }
  }

  // Contiguous US
  if (la >= 24.4 && la < 49.0 && lo >= -124.85 && lo <= -66.9) return 'US'

  // Broader Canada leftovers
  if (la >= 41.6 && la <= 83.2 && lo >= -141.1 && lo <= -52.0) return 'CA'

  return 'OTHER'
}

function inGreatBritain(la, lo) {
  // Mainland GB (excl. Ireland longitudes for southern band)
  if (la >= 49.85 && la <= 58.7 && lo >= -6.5 && lo <= 1.8) return true
  // Northern Scotland / Orkney-ish
  if (la > 58.7 && la <= 60.9 && lo >= -7.6 && lo <= -0.5) return true
  return false
}

function inNorthernIreland(la, lo) {
  return la >= 54.0 && la <= 55.35 && lo >= -8.25 && lo <= -5.4
}

function inCanadaSouthernBite(la, lo) {
  // Vancouver / Lower Mainland / Island south of 49 (Bellingham excluded via point box)
  if (la >= 48.2 && la < 49.05 && lo >= -125.5 && lo <= -122.2) return true
  // Windsor ON only (east of Detroit river) — Detroit pinned US
  if (la >= 42.25 && la <= 42.4 && lo >= -83.05 && lo <= -82.85) return true
  // Niagara Falls ON (west of NY) — NY pinned US
  if (la >= 43.05 && la <= 43.2 && lo >= -79.2 && lo < -79.07) return true
  // Toronto / GTA
  if (la >= 43.4 && la <= 44.0 && lo >= -79.8 && lo <= -78.9) return true
  return false
}

/** US cities on the south shore of the Great Lakes (Detroit–Buffalo band). */
function inUsGreatLakesSouthShore(la, lo) {
  // MI / OH / PA / NY lake shore — exclude Toronto which is north of lake
  if (la >= 41.3 && la <= 43.2 && lo >= -84.5 && lo <= -78.7) {
    // Keep southern Ontario north of the lake out (handled by CA bites / eastern CA)
    if (la >= 42.9 && lo >= -82.5 && lo <= -79.2) return false // Sarnia–Niagara ON fringe
    return true
  }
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
  if (/London|Edinburgh|Isle_of_Man|Jersey|Guernsey/i.test(tz)) return 'UK'
  // Europe/Dublin is Ireland → OTHER (R20)
  if (/Europe\/Dublin/i.test(tz)) return 'OTHER'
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

/** Permanent city fixtures for R20 regressions. */
export const REGION_CITY_FIXTURES = [
  { id: 'detroit', lat: 42.3314, lng: -83.0458, expect: 'US' },
  { id: 'bellingham', lat: 48.7498, lng: -122.4787, expect: 'US' },
  { id: 'niagara-falls-ny', lat: 43.0962, lng: -79.0377, expect: 'US' },
  { id: 'erie-pa', lat: 42.1292, lng: -80.0851, expect: 'US' },
  { id: 'montreal', lat: 45.5017, lng: -73.5673, expect: 'CA' },
  { id: 'ottawa', lat: 45.4215, lng: -75.6972, expect: 'CA' },
  { id: 'quebec-city', lat: 46.8139, lng: -71.208, expect: 'CA' },
  { id: 'dublin', lat: 53.3498, lng: -6.2603, expect: 'OTHER' },
  { id: 'cork', lat: 51.8985, lng: -8.4756, expect: 'OTHER' },
  { id: 'calais', lat: 50.9513, lng: 1.8587, expect: 'OTHER' },
  { id: 'monterrey', lat: 25.6866, lng: -100.3161, expect: 'OTHER' },
  { id: 'tijuana', lat: 32.5149, lng: -117.0382, expect: 'OTHER' },
  { id: 'nassau', lat: 25.0443, lng: -77.3503, expect: 'OTHER' },
]
