/**
 * Shared app → engine options builder (R12 #8).
 * Pure: no DOM. app.js wraps this with live prefs/select values.
 */

import { resolveFxSourceOptions, getCrossRate } from './engine.js'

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
  fxCache = null,
  strings = null,
} = {}) {
  const fxSrc = resolveFxSourceOptions({
    srcConfig,
    manualSrc,
    lang,
    languages: languages || [lang],
    timeZone,
    manualSourceCurrency: sourceCurrencyConfig,
    sourceCurrencyConfig,
  })
  const fxEnabled = currencyConfig !== 'OFF' && fxSrc.source !== 'OFF'
  const rate = fxEnabled ? getCrossRate(fxSrc.source, currencyConfig, fxCache) : null
  return {
    text,
    targetCurrency: fxEnabled ? currencyConfig : 'OFF',
    sourceCurrency: fxSrc.source === 'OFF' ? 'USD' : fxSrc.source,
    manualSourceCurrency: sourceCurrencyConfig,
    sourceCurrencyConfig,
    lockSourceCurrency: Boolean(fxSrc.lock && fxSrc.source !== 'OFF'),
    autoCurrencyRegion: fxSrc.auto,
    srcConfig,
    industryMode,
    fxCache,
    exchangeRate: rate,
    includeCurrencyHits: fxEnabled,
    lang,
    numberLocale: lang,
    timeZone,
    strings: strings || undefined,
  }
}
