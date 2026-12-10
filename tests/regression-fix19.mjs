/**
 * Permanent Round 19 regression corpus (includes fix18b + A/B/C/E locks).
 */
import { appEngineOptions } from '../js/app-engine-options.js'

const us = { srcConfig: 'US', manualSrc: 'US', lang: 'en-US' }
const uk = { srcConfig: 'UK', manualSrc: 'UK', lang: 'en-GB' }
const ca = { srcConfig: 'CA', manualSrc: 'CA', lang: 'en-CA' }

export function realAppOpts(partial = {}) {
  return appEngineOptions({
    sourceCurrencyConfig: 'OFF',
    currencyConfig: 'OFF',
    ...partial,
  })
}

export const MULTILINE_MPH_CORPUS = '35 MPH\n5 MPH\nMAX SPEED 70'

/** @type {Array<{id:string,raw:string,opts?:object,expect:object}>} */
export const REGRESSION_FIX19 = [
  // fix18b
  {
    id: 'r19-fix18b-us',
    raw: MULTILINE_MPH_CORPUS,
    opts: realAppOpts(us),
    expect: { labels: ['56.33 km/h', '8.05 km/h', '110 km/h'] },
  },
  {
    id: 'r19-fix18b-uk',
    raw: MULTILINE_MPH_CORPUS,
    opts: realAppOpts(uk),
    expect: { labels: ['56.33 km/h', '8.05 km/h', '110 km/h'] },
  },

  // UK/CA gal/cups stay imperial / metric cups (fix18 typo correction — lock)
  {
    id: 'r19-uk-4gal',
    raw: 'Limit 4 gal',
    opts: realAppOpts(uk),
    expect: { someLabel: /18[,.]18\s*L/ },
  },
  {
    id: 'r19-ca-4gal',
    raw: 'Limit 4 gal',
    opts: realAppOpts(ca),
    expect: { someLabel: /18[,.]18\s*L/ },
  },
  {
    id: 'r19-uk-1gal',
    raw: '1 gal',
    opts: realAppOpts(uk),
    expect: { someLabel: /4[,.]55\s*L/ },
  },
  {
    id: 'r19-uk-12cups',
    raw: 'MAX 12 cups',
    opts: realAppOpts(uk),
    expect: { labels: ['3 L'] },
  },
  {
    id: 'r19-us-4gal',
    raw: 'Limit 4 gal',
    opts: realAppOpts(us),
    expect: { someLabel: /15[,.]14\s*L/ },
  },
  {
    id: 'r19-us-12cups',
    raw: 'MAX 12 cups',
    opts: realAppOpts(us),
    expect: { someLabel: /2[,.]84\s*L/ },
  },

  // A tbsp / bags / qt / pt / ft / in / mi
  {
    id: 'r19a-tbsp',
    raw: 'Max 2 tbsp',
    opts: realAppOpts(us),
    expect: { someLabel: /29[,.]57\s*ml/, units: ['tbsp'] },
  },
  { id: 'r19a-bags', raw: 'Max 4 bags', opts: realAppOpts(us), expect: { empty: true } },
  { id: 'r19a-qt', raw: 'Max 2 qt', opts: realAppOpts(us), expect: { units: ['quart'] } },
  { id: 'r19a-pt', raw: 'Limit 1 pt', opts: realAppOpts(us), expect: { units: ['pint'] } },
  { id: 'r19a-ft', raw: 'Max 6 ft', opts: realAppOpts(us), expect: { units: ['ft'] } },
  { id: 'r19a-in', raw: 'Limit 12 in', opts: realAppOpts(us), expect: { units: ['in'] } },
  { id: 'r19a-mi', raw: 'Max 2 mi', opts: realAppOpts(us), expect: { units: ['mi'] } },

  // B LIMIT plates (layout rewrite target)
  { id: 'r19b-30', raw: 'LIMIT 30', opts: realAppOpts(us), expect: { labels: ['50 km/h'] } },
  { id: 'r19b-20', raw: 'LIMIT 20', opts: realAppOpts(uk), expect: { labels: ['30 km/h'] } },
  { id: 'r19b-5', raw: 'LIMIT 5', opts: realAppOpts(uk), expect: { labels: ['8 km/h'] } },
  { id: 'r19b-comma30', raw: '30,', opts: realAppOpts(us), expect: { empty: true } },

  // C Net wt ≠ money; lumber ×; pack ml
  {
    id: 'r19c-netwt-centg',
    raw: 'Net wt 454 ¢g',
    opts: { ...realAppOpts(us), includeCurrencyHits: true, autoCurrencyRegion: true, targetCurrency: 'OFF' },
    expect: { noCurrency: true },
  },
  {
    id: 'r19c-454cg',
    raw: '454 ¢g',
    opts: { ...realAppOpts(us), includeCurrencyHits: true, autoCurrencyRegion: true, targetCurrency: 'OFF' },
    expect: { noCurrency: true },
  },
  {
    id: 'r19c-lumber',
    raw: '2 × 4 in',
    opts: realAppOpts(us),
    expect: { someLabel: /5[,.]08|10[,.]16/ },
  },
  { id: 'r19c-pack-ml', raw: '6 × 330 ml', opts: realAppOpts(us), expect: { empty: true } },

  // Locks from fix18s
  { id: 'r19-lock-30mph', raw: '30 mph', opts: realAppOpts(us), expect: { labels: ['50 km/h'] } },
  {
    id: 'r19-lock-beer',
    raw: '12 oz beer',
    opts: realAppOpts({ lang: 'de', manualSrc: 'AUTO', srcConfig: 'US' }),
    expect: { someLabel: /354[,.]9\s*ml/ },
  },
  {
    id: 'r19-lock-hp',
    raw: '200 hp',
    opts: realAppOpts({ lang: 'de', manualSrc: 'AUTO', srcConfig: 'US' }),
    expect: { empty: true },
  },
]
