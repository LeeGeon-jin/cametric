/**
 * Permanent regression corpus for fix13 / fix13b / fix14 / fix15 / fix16.
 * Every sample: { id, raw, opts?, expect } where expect is one of:
 *   { labels: string[] }           — each label must appear
 *   { someLabel: RegExp|string }   — at least one label matches
 *   { units: string[] }            — unit codes present
 *   { empty: true }                — zero hits
 *   { noCurrency: true }           — no currency / price_* hits
 *   { value: number, unit: string }
 *   { rejectSanity: true }
 */
import { appEngineOptions } from '../js/app-engine-options.js'

const us = { srcConfig: 'US' }
const uk = { srcConfig: 'UK' }
const ca = { srcConfig: 'CA' }

const offMoney = appEngineOptions({
  sourceCurrencyConfig: 'OFF',
  currencyConfig: 'OFF',
  srcConfig: 'US',
})

const usMoney = {
  srcConfig: 'US',
  includeCurrencyHits: true,
  autoCurrencyRegion: true,
  targetCurrency: 'OFF',
}

const ukMoney = {
  srcConfig: 'UK',
  includeCurrencyHits: true,
  autoCurrencyRegion: true,
  manualSrc: 'UK',
  targetCurrency: 'OFF',
}

/** @type {Array<{id:string,raw:string,opts?:object,expect:object}>} */
export const REGRESSION_FIX13_16 = [
  // —— fix13 / fix13b speed table ——
  { id: 'f13-speed-30', raw: 'Speed limit 30', opts: us, expect: { labels: ['50 km/h'] } },
  { id: 'f13-speed-70', raw: 'SPEED LIMIT 70', opts: uk, expect: { labels: ['110 km/h'] } },
  { id: 'f13-max-30-mph', raw: 'Max 30 mph', opts: us, expect: { labels: ['50 km/h'] } },
  { id: 'f13-limit-55', raw: 'Limit 55', opts: us, expect: { labels: ['90 km/h'] } },
  { id: 'f13-zone-30', raw: '30 mph zone', opts: us, expect: { labels: ['50 km/h'] } },
  { id: 'f13b-5', raw: 'Speed limit 5 mph', opts: us, expect: { labels: ['8 km/h'] } },
  { id: 'f13b-10-zone', raw: '10 mph zone', opts: us, expect: { labels: ['15 km/h'] } },
  { id: 'f13b-15-zone', raw: '15 mph zone', opts: uk, expect: { labels: ['25 km/h'] } },
  // R17: 红圈仅真实版式 — free-text "red circle"/"square" no longer convert
  { id: 'f13b-red-5', raw: 'red circle 5', opts: uk, expect: { empty: true } },
  { id: 'f13b-square-10', raw: 'square 10', opts: us, expect: { empty: true } },
  { id: 'f13b-limit-5', raw: 'LIMIT 5', opts: uk, expect: { labels: ['8 km/h'] } },
  { id: 'f13b-limit-10', raw: 'Limit 10', opts: us, expect: { labels: ['15 km/h'] } },
  { id: 'f13-ca-100', raw: 'Speed limit 100', opts: ca, expect: { labels: ['100 km/h'] } },
  { id: 'f13-wind', raw: 'Wind 30 mph', opts: { ...us, industryMode: 'weather' }, expect: { someLabel: /48\.28|48,28/ } },
  { id: 'f13-pence', raw: '99p', opts: ukMoney, expect: { someLabel: /£|0\.99/ } },
  { id: 'f13-1080p', raw: '1080p', opts: ukMoney, expect: { empty: true } },
  { id: 'f13-miles-5', raw: '5 miles', opts: us, expect: { labels: ['8.0 km'] } },

  // —— fix14 ——
  { id: 'f14-ibs', raw: '5 Ib', opts: us, expect: { value: 5, unit: 'lb' } },
  { id: 'f14-cents', raw: '99¢', opts: usMoney, expect: { labels: ['$0.99'] } },
  { id: 'f14-frac-in', raw: '2½"', opts: us, expect: { value: 2.5, unit: 'in' } },
  { id: 'f14-frac-cup', raw: '1½ cups', opts: us, expect: { value: 1.5, unit: 'cup' } },
  { id: 'f14-fr-ca', raw: '2,99 $/lb', opts: { srcConfig: 'CA', numberLocale: 'fr-CA', includeCurrencyHits: true, autoCurrencyRegion: true, targetCurrency: 'OFF' }, expect: { value: 2.99, unit: 'lb' } },
  { id: 'f14-max-tonne', raw: 'Max 7.5T', opts: uk, expect: { value: 7.5, unit: 'tonne' } },
  // R18: 公制同值气泡禁 — Limit/Max + g/kg stay empty (not speed, not metric bubble)
  { id: 'f14-limit-g', raw: 'Limit 500 g', opts: us, expect: { empty: true } },
  { id: 'f14-max-kg', raw: 'Max 2 kg', opts: uk, expect: { empty: true } },
  { id: 'f14-bare-30', raw: '30', opts: us, expect: { empty: true } },
  { id: 'f14-bare-100', raw: '100', opts: us, expect: { empty: true } },
  { id: 'f14-0-60', raw: '0-60 mph', opts: us, expect: { units: ['mph'] } },
  { id: 'f14-rev-q', raw: 'Q 50', opts: { ...offMoney, includeCurrencyHits: true }, expect: { noCurrency: true } },
  { id: 'f14-rev-k', raw: 'K 50', opts: { ...offMoney, includeCurrencyHits: true }, expect: { noCurrency: true } },
  { id: 'f14-range-money', raw: '$5-10', opts: usMoney, expect: { someLabel: /\$/ } },

  // —— fix15 ——
  { id: 'f15-eu-en', raw: '2.500 lb', opts: { ...us, lang: 'en', numberLocale: 'en' }, expect: { empty: true } },
  { id: 'f15-absurd-in', raw: '215"', opts: us, expect: { empty: true } },
  { id: 'f15-max-bare', raw: 'Max 30', opts: us, expect: { labels: ['50 km/h'] } },
  { id: 'f15-maximum-70', raw: 'MAXIMUM 70', opts: uk, expect: { labels: ['110 km/h'] } },
  { id: 'f15-gusts', raw: 'Gusts 40 mph', opts: us, expect: { units: ['mph'] } },
  { id: 'f15-walk', raw: 'Walk 3 mph', opts: us, expect: { units: ['mph'] } },
  { id: 'f15-hurricane', raw: 'Hurricane 120 mph', opts: us, expect: { units: ['mph'] } },
  { id: 'f15-12-ibs', raw: '12 Ibs', opts: us, expect: { value: 12, unit: 'lb' } },
  { id: 'f15-12-oz', raw: '12 OZ', opts: us, expect: { value: 12, unit: 'oz' } },
  { id: 'f15-height', raw: "6'2\"", opts: us, expect: { value: 74, unit: 'height_in' } },
  { id: 'f15-rev-ft', raw: 'Ft 100', opts: { ...offMoney, includeCurrencyHits: true }, expect: { noCurrency: true } },
  { id: 'f15-rev-lei', raw: 'lei 20', opts: { ...offMoney, includeCurrencyHits: true }, expect: { noCurrency: true } },

  // —— fix16 ——
  { id: 'f16-limit-each', raw: 'Limit 5 each', opts: us, expect: { empty: true } },
  { id: 'f16-max-per-pack', raw: 'Max 10 per pack', opts: us, expect: { empty: true } },
  { id: 'f16-limit-items', raw: 'Limit 2 items', opts: us, expect: { empty: true } },
  { id: 'f16-max-customer', raw: 'Max 3 customer', opts: us, expect: { empty: true } },
  { id: 'f16-max-household', raw: 'Max 4 household', opts: us, expect: { empty: true } },
  { id: 'f16-kmh-no-convert', raw: '50 km/h', opts: us, expect: { empty: true } },
  { id: 'f16-30-kmh', raw: '30 km/h', opts: us, expect: { empty: true } },
  { id: 'f16-mph-plate', raw: '30 MPH', opts: us, expect: { labels: ['50 km/h'] } },
  { id: 'f16-10-mph-plate', raw: '10 MPH', opts: us, expect: { labels: ['15 km/h'] } },
  { id: 'f16-max-speed-sign', raw: 'MAX SPEED 70', opts: us, expect: { labels: ['110 km/h'] } },
  { id: 'f16-car-max', raw: 'Car Max 120 mph', opts: { ...us, manualSrc: 'US' }, expect: { units: ['mph'], someLabel: /193/ } },
  // R17: free-text red circle empty; use LIMIT for plate table
  { id: 'f16-red-quote', raw: 'red circle 5"', opts: { ...uk, manualSrc: 'UK' }, expect: { empty: true } },
  { id: 'f16-limit-5-quote', raw: 'LIMIT 5', opts: { ...uk, manualSrc: 'UK' }, expect: { labels: ['8 km/h'] } },
  { id: 'f16-de-2500', raw: '2.500 lb', opts: { srcConfig: 'US', lang: 'de', numberLocale: 'de', manualSrc: 'AUTO' }, expect: { someLabel: /1[.,\s]?134\s*kg/ } },
  { id: 'f16-fr-2500', raw: '2.500 lb', opts: { srcConfig: 'US', lang: 'fr', numberLocale: 'fr', manualSrc: 'AUTO' }, expect: { someLabel: /1[.,\s]?134\s*kg/ } },
  { id: 'f16-x-ml', raw: '×330ml', opts: us, expect: { empty: true } },
  { id: 'f16-half-mile', raw: '½ mile', opts: { ...us, manualSrc: 'US' }, expect: { labels: ['0.8 km'] } },
  { id: 'f16-5-10', raw: "5'10\"", opts: { ...us, manualSrc: 'US' }, expect: { someLabel: /1\.78|1,78/ } },
  { id: 'f16-2500lb', raw: '2500 lb', opts: { ...us, manualSrc: 'US' }, expect: { someLabel: /1,134 kg|1\.134 kg|1 134 kg/ } },
  { id: 'f16-out-oz', raw: '12 oz', opts: { srcConfig: 'US', lang: 'de', manualSrc: 'AUTO' }, expect: { units: ['oz'] } },
  { id: 'f16-out-bare350', raw: 'Bake at 350', opts: { srcConfig: 'US', lang: 'ja', manualSrc: 'AUTO', industryMode: 'baking' }, expect: { empty: true } },
  { id: 'f16-out-mph-precise', raw: '30 MPH', opts: { srcConfig: 'US', lang: 'zh', manualSrc: 'AUTO' }, expect: { units: ['mph'], someLabel: /48/ } },
]

/** Reverse short-token list that must stay 0 money on real app path (locked or OFF). */
export const REVERSE_SOURCE_CORPUS = [
  'Q 50', 'K 50', 'L 50', 'D 50', 'MT 500', 'Le 10', 'KM 50', 'US$ 10',
  'lei 20', 'kr 50', '50 kr', 'P 50', 'Sr 10', 'Rs 500', 'Ft 100', '100 Ft',
  'km 5', 'page 12', 'Grade 3', '1080p', 'zip MT 10001',
  'Vitamin D 1000', 'R 99', 'FG 100', 'Br 200', '720p',
  // R19 E — additional silent-wrong money traps
  'Q 4', 'MT 59601', 'US$ 99', 'kr 5', '5 Ft tall', 'zip MT 59601',
]

/** Locked FX sources that must not invent reverse short-token money (R19 H). */
export const REVERSE_LOCK_SOURCES = [
  'EUR', 'JPY', 'SGD', 'AUD', 'CHF', 'GTQ', 'ZMW', 'HNL', 'GMD', 'MZN', 'SLE', 'KMF',
]
