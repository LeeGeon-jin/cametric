/**
 * Permanent Round 19 region corpus: GPS → IP → locale/TZ policies.
 */
import { appEngineOptions } from '../js/app-engine-options.js'
import { analyzeText, isUscaukContext } from '../js/engine.js'
import {
  countryFromLatLng,
  mapCountryToRegion,
  regionFromLocaleTz,
  resolveAutoRegion,
} from '../js/region-locate.js'

/** Representative lat/lng fixtures (offline packed boundaries). */
export const GPS_FIXTURES = [
  { id: 'gps-us-nyc', lat: 40.7128, lng: -74.006, expect: 'US' },
  { id: 'gps-us-la', lat: 34.05, lng: -118.25, expect: 'US' },
  { id: 'gps-ca-toronto', lat: 43.65, lng: -79.38, expect: 'CA' },
  { id: 'gps-ca-vancouver', lat: 49.28, lng: -123.12, expect: 'CA' },
  { id: 'gps-uk-london', lat: 51.5074, lng: -0.1278, expect: 'UK' },
  { id: 'gps-uk-manchester', lat: 53.48, lng: -2.24, expect: 'UK' },
  { id: 'gps-de-berlin', lat: 52.52, lng: 13.405, expect: 'OTHER' },
  { id: 'gps-jp-tokyo', lat: 35.68, lng: 139.76, expect: 'OTHER' },
]

export const IP_FIXTURES = [
  { id: 'ip-us', country: 'US', expect: 'US' },
  { id: 'ip-ca', country: 'CA', expect: 'CA' },
  { id: 'ip-gb', country: 'GB', expect: 'UK' },
  { id: 'ip-de', country: 'DE', expect: 'OTHER' },
  { id: 'ip-jp', country: 'JP', expect: 'OTHER' },
]

export const LOCALE_FIXTURES = [
  { id: 'locale-en-us', lang: 'en-US', timeZone: 'America/Chicago', expect: 'US' },
  { id: 'locale-en-ca', lang: 'en-CA', timeZone: 'America/Toronto', expect: 'CA' },
  { id: 'locale-en-gb', lang: 'en-GB', timeZone: 'Europe/London', expect: 'UK' },
  { id: 'locale-de', lang: 'de', timeZone: 'Europe/Berlin', expect: 'OTHER' },
  { id: 'locale-ja', lang: 'ja', timeZone: 'Asia/Tokyo', expect: 'OTHER' },
]

/** Policy probes: same region drives speed table / outside explicit / industry gate. */
export function policyProbe(region, locationRegion = region) {
  const manualSrc = 'AUTO'
  const opts = appEngineOptions({
    srcConfig: region === 'OTHER' ? 'US' : region,
    manualSrc,
    lang: region === 'OTHER' ? 'de' : region === 'UK' ? 'en-GB' : region === 'CA' ? 'en-CA' : 'en-US',
    languages: [region === 'OTHER' ? 'de' : 'en-US'],
    timeZone: region === 'OTHER' ? 'Europe/Berlin' : 'UTC',
    locationRegion,
    sourceCurrencyConfig: 'OFF',
    currencyConfig: 'OFF',
  })
  const usca = isUscaukContext(opts)
  const limit30 = analyzeText('LIMIT 30', opts).map((h) => h.label)
  const bare350 = analyzeText('Bake at 350', { ...opts, industryMode: 'baking' })
  const oz = analyzeText('12 oz', opts)
  return {
    usca,
    limit30,
    bare350Empty: bare350.length === 0,
    ozOk: oz.some((h) => h.unit === 'oz'),
    hideIndustry: !!opts.hideIndustryUi,
  }
}

export async function assertCascadeFixtures() {
  for (const f of GPS_FIXTURES) {
    const got = countryFromLatLng(f.lat, f.lng)
    if (got !== f.expect) throw new Error(`${f.id}: ${got} != ${f.expect}`)
  }
  for (const f of IP_FIXTURES) {
    const got = mapCountryToRegion(f.country)
    if (got !== f.expect) throw new Error(`${f.id}: ${got} != ${f.expect}`)
  }
  for (const f of LOCALE_FIXTURES) {
    const got = regionFromLocaleTz({ lang: f.lang, timeZone: f.timeZone })
    if (got !== f.expect) throw new Error(`${f.id}: ${got} != ${f.expect}`)
  }
  // Cascade: GPS wins over IP/locale
  const gps = await resolveAutoRegion({
    manualSrc: 'AUTO',
    lat: 51.5,
    lng: -0.12,
    ipCountry: 'US',
    lang: 'ja',
    timeZone: 'Asia/Tokyo',
    skipIp: true,
  })
  if (gps.region !== 'UK' || gps.source !== 'gps') throw new Error('gps cascade ' + JSON.stringify(gps))
  // Deny GPS + IP
  const ip = await resolveAutoRegion({
    manualSrc: 'AUTO',
    skipGps: true,
    ipCountry: 'CA',
    lang: 'de',
    timeZone: 'Europe/Berlin',
  })
  if (ip.region !== 'CA' || ip.source !== 'ip') throw new Error('ip cascade ' + JSON.stringify(ip))
  // Offline locale
  const loc = await resolveAutoRegion({
    manualSrc: 'AUTO',
    skipGps: true,
    skipIp: true,
    lang: 'de',
    timeZone: 'Europe/Berlin',
  })
  if (loc.region !== 'OTHER' || loc.source !== 'locale') throw new Error('locale cascade ' + JSON.stringify(loc))
}
