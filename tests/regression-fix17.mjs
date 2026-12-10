/**
 * Permanent Round 17 regression samples (extend fix13–16).
 * Every sample exercised via analyzeText + real-app OCR harness (degraded dual).
 */
import { appEngineOptions } from '../js/app-engine-options.js'

const us = { srcConfig: 'US', manualSrc: 'US' }
const uk = { srcConfig: 'UK', manualSrc: 'UK' }
const de = appEngineOptions({ lang: 'de', manualSrc: 'AUTO', srcConfig: 'US' })
const fr = appEngineOptions({ lang: 'fr', manualSrc: 'AUTO', srcConfig: 'US' })

/** @type {Array<{id:string,raw:string,opts?:object,expect:object,ocr?:boolean}>} */
export const REGRESSION_FIX17 = [
  // A Limit/Max + imperial unit；公制 g/kg 同值气泡禁（R18 更正）
  { id: 'r17a-limit-g', raw: 'Limit 500 g', opts: us, expect: { empty: true }, ocr: true },
  { id: 'r17a-max-kg', raw: 'Max 2 kg', opts: uk, expect: { empty: true }, ocr: true },
  { id: 'r17a-limit-lb', raw: 'Limit 5 lb', opts: us, expect: { someLabel: /2\.27|2,27/ }, ocr: true },
  { id: 'r17a-out-oz', raw: '12 oz', opts: de, expect: { units: ['oz'] }, ocr: true },

  // B LIMIT case; Max speed precise; red-circle text empty
  { id: 'r17b-LIMIT-25', raw: 'LIMIT 25', opts: us, expect: { labels: ['40 km/h'] }, ocr: true },
  { id: 'r17b-limit-25', raw: 'Limit 25', opts: us, expect: { labels: ['40 km/h'] }, ocr: true },
  {
    id: 'r17b-max-speed-precise',
    raw: 'Max speed 70',
    opts: us,
    expect: { units: ['mph'], someLabel: /112/ },
    ocr: true,
  },
  {
    id: 'r17b-MAX-SPEED-table',
    raw: 'MAX SPEED 70',
    opts: us,
    expect: { labels: ['110 km/h'] },
    ocr: true,
  },
  { id: 'r17b-red-circle-empty', raw: 'red circle 5', opts: uk, expect: { empty: true }, ocr: true },

  // E reverse currency stay 0 (spot checks; full list in REVERSE_SOURCE_CORPUS)
  {
    id: 'r17e-q50',
    raw: 'Q 50',
    opts: { ...de, includeCurrencyHits: true, sourceCurrencyConfig: 'OFF', currencyConfig: 'OFF' },
    expect: { noCurrency: true },
  },

  // F 外区 6′ / ℉ / acre
  { id: 'r17f-feet-prime', raw: "6'", opts: de, expect: { units: ['ft'], someLabel: /1[,.]83/ }, ocr: true },
  { id: 'r17f-feet-prime-u', raw: '6′', opts: de, expect: { units: ['ft'] }, ocr: true },
  { id: 'r17f-fahrenheit', raw: '72℉', opts: de, expect: { units: ['fahrenheit'], someLabel: /22/ }, ocr: true },
  { id: 'r17f-acre', raw: '1 acre', opts: de, expect: { units: ['acre'], someLabel: /0[,.]4/ }, ocr: true },
  { id: 'r17f-acre-fr', raw: '1 acre', opts: fr, expect: { units: ['acre'] }, ocr: true },
]

export { REGRESSION_FIX13_16, REVERSE_SOURCE_CORPUS } from './regression-fix13-16.mjs'
