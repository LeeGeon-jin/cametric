/**
 * Permanent Round 21 regression corpus.
 */
import { appEngineOptions } from '../js/app-engine-options.js'
import { REGION_CITY_FIXTURES, REGION_BORDER_GRID } from '../js/region-locate.js'

export { REGION_CITY_FIXTURES, REGION_BORDER_GRID }

export function realAppOpts(partial = {}) {
  return appEngineOptions({
    sourceCurrencyConfig: 'OFF',
    currencyConfig: 'OFF',
    ...partial,
  })
}

/** R21 §4 — locked source → no money (incl. US$ / Kč). */
export const REVERSE_FX_SAMPLES_R21 = [
  'US$ 99',
  'Kč 5',
  'Q 4',
  'MT 59601',
  'K 50',
  'lei 5',
  'kr 5',
]

export const REGRESSION_FIX21 = [
  {
    id: 'r21-speed-limit',
    raw: 'SPEED LIMIT\n45\nMPH',
    opts: realAppOpts({ srcConfig: 'US', manualSrc: 'US' }),
    expect: { labels: ['70 km/h'] },
  },
  {
    id: 'r21-max70-limit45',
    raw: 'Max 70\nLimit 45',
    opts: realAppOpts({ srcConfig: 'US', manualSrc: 'US' }),
    expect: { labels: ['70 km/h'] },
  },
  {
    id: 'r21-lumber-one',
    raw: '2 × 4 in',
    opts: realAppOpts({ srcConfig: 'US', manualSrc: 'US' }),
    expect: { someLabel: /5[,.]08\s*×\s*10[,.]16\s*cm/ },
  },
  {
    id: 'r21-fr-12500',
    raw: '12 500 miles',
    opts: realAppOpts({ srcConfig: 'US', manualSrc: 'US', lang: 'fr', numberLocale: 'fr' }),
    expect: { someLabel: /20\s*117\s*km/ },
  },
]
