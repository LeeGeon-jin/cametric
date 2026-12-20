/**
 * Round 19–21 region: GPS → free IP → language/timezone.
 * R21: real offline US/CA/UK polygons (no city patch boxes); free IP country only.
 * Territories: unit maps + no auto currency; UM → OTHER.
 */
import { regionFromPolygons, classifyLatLng } from './region-polygons.js'
import {
  mapTerritoryIsoToUnitRegion,
  TERRITORY_GPS_FIXTURES,
  TERRITORY_IP_FIXTURES,
  territoryBlocksCurrencyAuto,
} from './region-territories.js'

export {
  TERRITORY_GPS_FIXTURES,
  TERRITORY_IP_FIXTURES,
  territoryBlocksCurrencyAuto,
  mapTerritoryIsoToUnitRegion,
}
export { classifyLatLng }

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
 * Map ISO-ish country codes to CAMetric **unit** region buckets.
 * Territories: GU/VI/MP/AS→US; FK/SH/JE/GG/IM/KY/AI/MS/TC→UK; PR/VG/…/UM→OTHER.
 * UM (Wake/Midway) is OTHER (not US). Auto currency gated separately via ISO.
 * @returns {'US'|'CA'|'UK'|'OTHER'}
 */
export function mapCountryToRegion(country) {
  const c = String(country || '')
    .toUpperCase()
    .trim()
  if (!c) return 'OTHER'
  if (c === 'US' || c === 'USA') return 'US'
  if (c === 'CA' || c === 'CAN') return 'CA'
  if (c === 'GB' || c === 'UK') return 'UK'
  const terr = mapTerritoryIsoToUnitRegion(c)
  if (terr) return terr
  return 'OTHER'
}

/**
 * Offline real polygons (R21) + territory footprints.
 */
export function countryFromLatLng(lat, lng) {
  return regionFromPolygons(lat, lng)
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
    const classified = classifyLatLng(lat, lng)
    return {
      ok: true,
      source: 'gps',
      region: classified.region,
      country: classified.country,
      territory: !!classified.territory,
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

/** Two-letter ISO country; rejects unit-region placeholders such as OTHER. */
function isoCountryCode(country) {
  const c = String(country || '')
    .toUpperCase()
    .trim()
  return /^[A-Z]{2}$/.test(c) ? c : null
}

/**
 * GPS polygons only classify US/CA/UK. When GPS lands on OTHER with no ISO,
 * fill country from free IP so OTHER geo-currency can use AU/JP/FR/….
 */
async function countryForGpsOther(region, country, options = {}) {
  const existing = isoCountryCode(country)
  if (existing) return existing
  const r = String(region || '').toUpperCase()
  if (r === 'US' || r === 'CA' || r === 'UK' || r === 'GB') return r === 'GB' ? 'UK' : r
  if (r !== 'OTHER') return existing
  if (options.ipCountry) return isoCountryCode(options.ipCountry)
  if (options.ipResult?.ok) return isoCountryCode(options.ipResult.country)
  if (options.skipIp) return null
  const ip = await detectIpCountry(options)
  return ip.ok ? isoCountryCode(ip.country) : null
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
    const region = options.gpsResult.region
    return {
      region,
      source: 'gps',
      country: await countryForGpsOther(region, options.gpsResult.country, options),
      territory: !!options.gpsResult.territory,
    }
  }
  if (options.skipGps) {
    /* fall through */
  } else if (options.lat != null && options.lng != null) {
    const classified = classifyLatLng(options.lat, options.lng)
    return {
      region: classified.region,
      source: 'gps',
      country: await countryForGpsOther(classified.region, classified.country, options),
      territory: !!classified.territory,
    }
  } else {
    const gps = await detectGpsRegion(options)
    if (gps.ok && gps.region) {
      return {
        region: gps.region,
        source: 'gps',
        country: await countryForGpsOther(gps.region, gps.country, options),
        territory: !!gps.territory,
        lat: gps.lat,
        lng: gps.lng,
      }
    }
  }

  if (options.ipCountry) {
    const iso = String(options.ipCountry).toUpperCase()
    const region = mapCountryToRegion(iso)
    return { region, source: 'ip', country: iso, territory: territoryBlocksCurrencyAuto(iso) }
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

/** Permanent named city fixtures (R20 + R21 border corrections). */
export const REGION_CITY_FIXTURES = [
  // R20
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
  // R21 — R20 city-box breakages
  { id: 'windsor-on', lat: 42.3149, lng: -83.0364, expect: 'CA' },
  { id: 'boston', lat: 42.3601, lng: -71.0589, expect: 'US' },
  { id: 'albany', lat: 42.6526, lng: -73.7562, expect: 'US' },
  { id: 'hartford', lat: 41.7658, lng: -72.6734, expect: 'US' },
  { id: 'providence', lat: 41.824, lng: -71.4128, expect: 'US' },
  { id: 'portland-me', lat: 43.6591, lng: -70.2568, expect: 'US' },
  { id: 'burlington-vt', lat: 44.4759, lng: -73.2121, expect: 'US' },
  { id: 'syracuse', lat: 43.0481, lng: -76.1474, expect: 'US' },
  { id: 'rochester', lat: 43.1566, lng: -77.6088, expect: 'US' },
  { id: 'bangor', lat: 44.8016, lng: -68.7712, expect: 'US' },
  { id: 'massena-ny', lat: 44.9281, lng: -74.8919, expect: 'US' },
  { id: 'sault-ste-marie-mi', lat: 46.4953, lng: -84.3453, expect: 'US' },
  { id: 'miami', lat: 25.7617, lng: -80.1918, expect: 'US' },
  { id: 'tucson', lat: 32.2226, lng: -110.9747, expect: 'US' },
  { id: 'yuma', lat: 32.6927, lng: -114.6277, expect: 'US' },
  { id: 'nogales-az', lat: 31.3404, lng: -110.9342, expect: 'US' },
  { id: 'juarez', lat: 31.6904, lng: -106.4245, expect: 'OTHER' },
  { id: 'matamoros', lat: 25.869, lng: -97.5027, expect: 'OTHER' },
  { id: 'reynosa', lat: 26.0508, lng: -98.2979, expect: 'OTHER' },
  { id: 'nuevo-laredo', lat: 27.4864, lng: -99.5075, expect: 'OTHER' },
  { id: 'chihuahua', lat: 28.6353, lng: -106.0889, expect: 'OTHER' },
  { id: 'letterkenny', lat: 54.9539, lng: -7.7348, expect: 'OTHER' },
  { id: 'dundalk-ie', lat: 54.0, lng: -6.4167, expect: 'OTHER' },
  { id: 'point-roberts', lat: 48.99, lng: -123.065, expect: 'US' },
  // R23: OSM Blaine city patch → US (NE 10m alone misattributes ~131m)
  { id: 'blaine-wa', lat: 48.9937, lng: -122.7471, expect: 'US' },
  // Hawaii (state) still US; overseas territories via region-territories.js
  { id: 'honolulu', lat: 21.3069, lng: -157.8583, expect: 'US' },
  // R22 NE 10m must-pass (no rect heuristics)
  { id: 'montreal-mile-end', lat: 45.527, lng: -73.598, expect: 'CA' },
  { id: 'montreal-rosemont', lat: 45.558, lng: -73.58, expect: 'CA' },
  { id: 'montreal-nord', lat: 45.602, lng: -73.628, expect: 'CA' },
  { id: 'laval', lat: 45.606, lng: -73.712, expect: 'CA' },
  { id: 'windsor-u', lat: 42.304, lng: -83.066, expect: 'CA' },
  { id: 'sault-ste-marie-on', lat: 46.5219, lng: -84.3461, expect: 'CA' },
  // R23: Sault grid sample (~130m) must stay CA after denser pack
  { id: 'sault-grid', lat: 46.49, lng: -84.45, expect: 'CA' },
  { id: 'campobello', lat: 44.872, lng: -66.953, expect: 'CA' },
  // R24: ~111m south of 49°N → US (IBC parallel); was mislabeled CA under NE bias
  { id: 'p48999-us', lat: 48.999, lng: -108.099, expect: 'US' },
  { id: 'el-paso', lat: 31.7619, lng: -106.485, expect: 'US' },
  { id: 'key-west', lat: 24.5551, lng: -81.78, expect: 'US' },
  { id: 'ketchikan', lat: 55.3422, lng: -131.6461, expect: 'US' },
  { id: 'northwest-angle', lat: 49.35, lng: -95.15, expect: 'US' },
]

/**
 * Dense border-grid probes vs real polygons (R21).
 * Each point is a [lat, lng, expect] sample along US–CA / US–MX / UK–IE corridors.
 */
export const REGION_BORDER_GRID = [
  // 49th parallel mainland (avoid Strait of Georgia / VI longitudes)
  ...Array.from({ length: 24 }, (_, i) => {
    const lng = -122.8 + i * 0.2
    return [
      { id: `p49-s-${i}`, lat: 48.95, lng, expect: 'US' },
      { id: `p49-n-${i}`, lat: 49.05, lng, expect: 'CA' },
    ]
  }).flat(),
  // Detroit River samples
  { id: 'grid-detroit', lat: 42.33, lng: -83.05, expect: 'US' },
  { id: 'grid-windsor', lat: 42.31, lng: -83.03, expect: 'CA' },
  // US–MX samples
  { id: 'grid-elpaso', lat: 31.8, lng: -106.4, expect: 'US' },
  { id: 'grid-juarez', lat: 31.69, lng: -106.42, expect: 'OTHER' },
  { id: 'grid-laredo', lat: 27.53, lng: -99.48, expect: 'US' },
  { id: 'grid-nuevo-laredo', lat: 27.49, lng: -99.51, expect: 'OTHER' },
  // IE vs NI
  { id: 'grid-belfast', lat: 54.6, lng: -5.93, expect: 'UK' },
  { id: 'grid-letterkenny', lat: 54.95, lng: -7.73, expect: 'OTHER' },
  { id: 'grid-dundalk', lat: 54.0, lng: -6.42, expect: 'OTHER' },
]
