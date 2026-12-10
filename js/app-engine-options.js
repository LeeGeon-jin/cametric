/**
 * Shared app → engine options builder (R12 #8).
 * Pure: no DOM. app.js wraps this with live prefs/select values.
 */

import {
  resolveFxSourceOptions,
  getCrossRate,
  resolveIndustryAndOccasion,
  isUscaukContext,
} from './engine.js'

/**
 * @param {object} input
 * @returns {object} options for analyzeText / enrichHit
 */
export function appEngineOptions({
  text = '',
  lang = 'en',
  manualSrc = 'AUTO',
  srcConfig = 'US',
  sourceCurrencyConfig = 'OFF',
  currencyConfig = 'OFF',
  industryMode = 'auto',
  languages = null,
  timeZone = '',
  locationRegion = '',
  locationSource = '',
  fxCache = null,
  strings = null,
} = {}) {
  const gateOpts = {
    srcConfig,
    manualSrc,
    lang,
    languages: languages || [lang],
    timeZone,
    locationRegion,
    geoRegion: locationRegion,
    locationSource,
  }
  const fxSrc = resolveFxSourceOptions({
    ...gateOpts,
    manualSourceCurrency: sourceCurrencyConfig,
    sourceCurrencyConfig,
  })
  const fxEnabled = currencyConfig !== 'OFF' && fxSrc.source !== 'OFF'
  const rate = fxEnabled ? getCrossRate(fxSrc.source, currencyConfig, fxCache) : null
  // R16: outside US/CA/UK ignore industry prefs entirely
  const occ = resolveIndustryAndOccasion({
    ...gateOpts,
    industryMode: isUscaukContext(gateOpts) ? industryMode : 'off',
    text,
  })
  return {
    text,
    targetCurrency: fxEnabled ? currencyConfig : 'OFF',
    sourceCurrency: fxSrc.source === 'OFF' ? 'USD' : fxSrc.source,
    manualSourceCurrency: sourceCurrencyConfig,
    sourceCurrencyConfig,
    lockSourceCurrency: Boolean(fxSrc.lock && fxSrc.source !== 'OFF'),
    autoCurrencyRegion: fxSrc.auto,
    srcConfig,
    manualSrc,
    locationRegion: locationRegion || undefined,
    geoRegion: locationRegion || undefined,
    locationSource: locationSource || undefined,
    industryMode: occ.industryMode,
    occasion: occ.occasion,
    hideIndustryUi: !!occ.hideIndustryUi,
    fxCache,
    exchangeRate: rate,
    includeCurrencyHits: fxEnabled,
    lang,
    numberLocale: lang,
    timeZone,
    strings: strings || undefined,
  }
}
