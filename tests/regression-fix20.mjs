/**
 * Permanent Round 20 regression corpus (+ supplement).
 */
import { appEngineOptions } from '../js/app-engine-options.js'
import { REGION_CITY_FIXTURES } from '../js/region-locate.js'

export { REGION_CITY_FIXTURES }

export function realAppOpts(partial = {}) {
  return appEngineOptions({
    sourceCurrencyConfig: 'OFF',
    currencyConfig: 'OFF',
    ...partial,
  })
}

export const REVERSE_FX_SAMPLES_R20 = [
  'Q 4',
  'Q 5 kg',
  'K 5 mg',
  'lei 5',
  'Terminal D 20',
  'MT 59601',
  'Le 12 Dec',
  'km 100',
  'US$ 99',
  'kr 5',
  'P 5',
  'Sr 5 years',
  'Rs 5 stars',
  '5 Ft tall',
]

export const REGRESSION_FIX20 = [
  // Supplement: SPEED LIMIT multiline → table
  {
    id: 'r20-speed-limit-45',
    raw: 'SPEED LIMIT\n45\nMPH',
    opts: realAppOpts({ srcConfig: 'US', manualSrc: 'US' }),
    expect: { labels: ['70 km/h'] },
  },
  {
    id: 'r20-speed-limit-35',
    raw: 'SPEED LIMIT\n35 MPH',
    opts: realAppOpts({ srcConfig: 'US', manualSrc: 'US' }),
    expect: { labels: ['60 km/h'] },
  },
  // fix18b still exact without SPEED LIMIT
  {
    id: 'r20-fix18b-exact',
    raw: '35 MPH\n5 MPH\nMAX SPEED 70',
    opts: realAppOpts({ srcConfig: 'US', manualSrc: 'US' }),
    expect: { labels: ['56.33 km/h', '8.05 km/h', '110 km/h'] },
  },
  // Keep Max70/Limit45 → only Limit
  {
    id: 'r20-max70-limit45',
    raw: 'Max 70\nLimit 45',
    opts: realAppOpts({ srcConfig: 'US', manualSrc: 'US' }),
    expect: { labels: ['70 km/h'] },
  },
  // Lumber one dim pair
  {
    id: 'r20-lumber-pair',
    raw: '2 × 4 in',
    opts: realAppOpts({ srcConfig: 'US', manualSrc: 'US' }),
    expect: { someLabel: /5[,.]08\s*×\s*10[,.]16\s*cm/ },
  },
  // FR space thousands
  {
    id: 'r20-fr-12500-miles',
    raw: '12 500 miles',
    opts: realAppOpts({ srcConfig: 'US', manualSrc: 'US', lang: 'fr', numberLocale: 'fr' }),
    expect: { someLabel: /20\s*117\s*km/ },
  },
  {
    id: 'r20-fr-12500-ft',
    raw: '12 500 ft',
    opts: realAppOpts({ srcConfig: 'US', manualSrc: 'US', lang: 'fr', numberLocale: 'fr' }),
    expect: { someLabel: /3\s*810\s*m/ },
  },
  {
    id: 'r20-fr-2500-lb',
    raw: '2 500 lb',
    opts: realAppOpts({ srcConfig: 'US', manualSrc: 'US', lang: 'fr', numberLocale: 'fr' }),
    expect: { someLabel: /1\s*134\s*kg/ },
  },
  // Montreal CAD path
  {
    id: 'r20-montreal-prix',
    raw: 'Prix 2,99 $/lb',
    opts: {
      ...realAppOpts({
        srcConfig: 'CA',
        manualSrc: 'CA',
        lang: 'fr-CA',
        locationRegion: 'CA',
        sourceCurrencyConfig: 'OFF',
        currencyConfig: 'EUR',
      }),
      includeCurrencyHits: true,
      autoCurrencyRegion: true,
      fxCache: { rates: { USD: 1, CAD: 1.35, EUR: 0.92 }, base: 'USD' },
    },
    expect: { someLabel: /€4[,.](?:2|4)/ },
  },
]
