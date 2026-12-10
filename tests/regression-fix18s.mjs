/**
 * Round 18 supplement: multiline uppercase MPH exact; lock items 2–4.
 */
import { appEngineOptions } from '../js/app-engine-options.js'

const us = { srcConfig: 'US', manualSrc: 'US', lang: 'en-US' }
const uk = { srcConfig: 'UK', manualSrc: 'UK', lang: 'en-GB' }

/** Real app-path options (same wiring as shutter / manual analyze). */
export function realAppOpts(partial = {}) {
  return appEngineOptions({
    sourceCurrencyConfig: 'OFF',
    currencyConfig: 'OFF',
    ...partial,
  })
}

export const MULTILINE_MPH_CORPUS = '35 MPH\n5 MPH\nMAX SPEED 70'

/** @type {Array<{id:string,raw:string,opts?:object,expect:object}>} */
export const REGRESSION_FIX18S = [
  // 1 — change: multiline uppercase MPH → exact; MAX SPEED unchanged
  {
    id: 'r18s-1-us-multi',
    raw: MULTILINE_MPH_CORPUS,
    opts: realAppOpts({ ...us }),
    expect: {
      labels: ['56.33 km/h', '8.05 km/h', '110 km/h'],
      unitsIncludes: ['mph', 'speed_limit'],
    },
  },
  {
    id: 'r18s-1-uk-multi',
    raw: MULTILINE_MPH_CORPUS,
    opts: realAppOpts({ ...uk }),
    expect: {
      labels: ['56.33 km/h', '8.05 km/h', '110 km/h'],
    },
  },
  {
    id: 'r18s-1-max-speed-keep',
    raw: 'MAX SPEED 70',
    opts: realAppOpts({ ...us }),
    expect: { labels: ['110 km/h'] },
  },

  // 2 — lock: lone lowercase 30/15 mph → table
  {
    id: 'r18s-2-30mph-us',
    raw: '30 mph',
    opts: realAppOpts({ ...us }),
    expect: { labels: ['50 km/h'] },
  },
  {
    id: 'r18s-2-15mph-uk',
    raw: '15 mph',
    opts: realAppOpts({ ...uk }),
    expect: { labels: ['25 km/h'] },
  },

  // 3 — lock: outside 12 oz beer → liquid ml
  {
    id: 'r18s-3-oz-beer-de',
    raw: '12 oz beer',
    opts: realAppOpts({ lang: 'de', manualSrc: 'AUTO', srcConfig: 'US' }),
    expect: { someLabel: /354[,.]9\s*ml/, units: ['oz'] },
  },
  {
    id: 'r18s-3-oz-beer-ja',
    raw: '12 oz beer',
    opts: realAppOpts({ lang: 'ja', manualSrc: 'AUTO', srcConfig: 'US' }),
    expect: { someLabel: /354[,.]9\s*ml/ },
  },

  // 4 — lock: outside 200 hp → no conversion
  {
    id: 'r18s-4-hp-de',
    raw: '200 hp',
    opts: realAppOpts({ lang: 'de', manualSrc: 'AUTO', srcConfig: 'US' }),
    expect: { empty: true },
  },
  {
    id: 'r18s-4-hp-zh',
    raw: '200 hp',
    opts: realAppOpts({ lang: 'zh', manualSrc: 'AUTO', srcConfig: 'US' }),
    expect: { empty: true },
  },
]
