/**
 * Permanent Round 18 regression samples.
 */
import { appEngineOptions } from '../js/app-engine-options.js'

const us = { srcConfig: 'US', manualSrc: 'US' }
const uk = { srcConfig: 'UK', manualSrc: 'UK' }
const de = appEngineOptions({ lang: 'de', manualSrc: 'AUTO', srcConfig: 'US' })

const offMoney = appEngineOptions({
  sourceCurrencyConfig: 'OFF',
  currencyConfig: 'OFF',
  srcConfig: 'US',
  manualSrc: 'AUTO',
  lang: 'de',
})

/** @type {Array<{id:string,raw:string,opts?:object,expect:object}>} */
export const REGRESSION_FIX18 = [
  // Priority: 公制同值气泡禁
  { id: 'r18-5kg', raw: '5 kg', opts: us, expect: { empty: true } },
  { id: 'r18-max-2kg', raw: 'Max 2 kg', opts: us, expect: { empty: true } },
  { id: 'r18-limit-500g', raw: 'Limit 500 g', opts: us, expect: { empty: true } },
  { id: 'r18-454g', raw: '454 g', opts: us, expect: { empty: true } },

  // A Limit/Max + imperial units；外区也换
  { id: 'r18a-limit-gal', raw: 'Limit 1 gal', opts: us, expect: { units: ['gal'], someLabel: /3[,.]79/ } },
  { id: 'r18a-max-cups', raw: 'Max 2 cups', opts: us, expect: { units: ['cup'] } },
  { id: 'r18a-limit-psi', raw: 'Limit 32 psi', opts: us, expect: { units: ['psi'], someLabel: /220/ } },
  { id: 'r18a-max-floz', raw: 'Max 16 fl oz', opts: us, expect: { units: ['fl_oz'] } },
  { id: 'r18a-out-gal', raw: 'Limit 1 gal', opts: de, expect: { units: ['gal'] } },
  { id: 'r18a-out-psi', raw: 'Limit 32 psi', opts: de, expect: { units: ['psi'] } },
  { id: 'r18a-out-cups', raw: 'Max 2 cups', opts: de, expect: { units: ['cup'] } },

  // B real plate phrasing (LIMIT after layout rewrite)
  { id: 'r18b-limit-30', raw: 'LIMIT 30', opts: us, expect: { labels: ['50 km/h'] } },
  { id: 'r18b-limit-20', raw: 'LIMIT 20', opts: uk, expect: { labels: ['30 km/h'] } },
  { id: 'r18b-limit-5', raw: 'LIMIT 5', opts: uk, expect: { labels: ['8 km/h'] } },
  { id: 'r18b-bare-30', raw: '30', opts: us, expect: { empty: true } },

  // C Net wt 454 g ≠ ¢
  { id: 'r18c-netwt', raw: 'Net wt 454 g', opts: us, expect: { empty: true } },
  {
    id: 'r18c-netwt-c',
    raw: 'Net wt 454c',
    opts: { ...us, includeCurrencyHits: true, autoCurrencyRegion: true, targetCurrency: 'OFF' },
    expect: { noCurrency: true },
  },

  // E reverse currency 0
  { id: 'r18e-q50', raw: 'Q 50', opts: { ...offMoney, includeCurrencyHits: true }, expect: { noCurrency: true } },
  { id: 'r18e-lei', raw: 'lei 20', opts: { ...offMoney, includeCurrencyHits: true }, expect: { noCurrency: true } },
]
