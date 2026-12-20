/**
 * CAMetric conversion + detection engine (PROMPT_SPEC / Q6–Q7 + fix-11).
 */

import {
  LANG_REGION_CURRENCIES,
  CURRENCY_META,
  TARGET_FX_CURRENCIES,
  FX_REQUIRED_TARGETS,
  CURRENCY_SYMBOLS,
  getCurrencySymbol,
  currencyOptionLabel,
  disambiguateCurrencySymbol,
  localeCurrencyHint,
  buildCurrencyDetectionRules,
  countryLocalCurrency,
} from './currencies.js'
import { currencyHitAllowed } from './currency-guards.js'
import { normalizeOcrText, ocrSanityCheck } from './ocr-normalize.js'
import { recoverPostedDigitFromOcrJunk } from './sign-layout.js'
import {
  REGION_OCCASION_MATRIX,
  OCCASIONS,
  OCCASION_HINTS,
  LIQUID_STANDARDS,
  inferOccasion,
  getOccasionCell,
  isMetricContext,
  resolveOccasionDefaults,
  matrixStats,
} from './region-unit-matrix.js'

export {
  LANG_REGION_CURRENCIES,
  CURRENCY_META,
  TARGET_FX_CURRENCIES,
  FX_REQUIRED_TARGETS,
  CURRENCY_SYMBOLS,
  getCurrencySymbol,
  currencyOptionLabel,
  disambiguateCurrencySymbol,
  localeCurrencyHint,
  buildCurrencyDetectionRules,
  countryLocalCurrency,
  currencyHitAllowed,
  REGION_OCCASION_MATRIX,
  OCCASIONS,
  OCCASION_HINTS,
  LIQUID_STANDARDS,
  inferOccasion,
  getOccasionCell,
  isMetricContext,
  resolveOccasionDefaults,
  matrixStats,
}
export { normalizeOcrText, ocrSanityCheck } from './ocr-normalize.js'

export const LB_KG = 0.45359237
export const OZ_G = 28.349523125
export const FL_OZ_ML = 29.5735295625
export const GAL_L_US = 3.785411784
export const GAL_L_UK = 4.54609
/** @deprecated alias of US gallon; prefer gallonLitres(src) */
export const GAL_L = GAL_L_US
export const MI_KM = 1.609344

/** US/UK posted speed-limit mph → integer km/h (R12/R13). Wind mph does not use this table. */
export const SPEED_LIMIT_MPH_KMH = {
  5: 8,
  10: 15,
  15: 25,
  20: 30,
  25: 40,
  30: 50,
  35: 60,
  40: 65,
  45: 70,
  50: 80,
  55: 90,
  60: 100,
  65: 105,
  70: 110,
  75: 120,
  80: 130,
  85: 140,
  90: 145,
  95: 150,
  100: 160,
}

/** Convert a posted mph limit; table hit or round(km/h) to nearest 5. */
export function convertSpeedLimitMph(mph) {
  const v = Number(mph)
  if (!Number.isFinite(v)) return NaN
  if (Object.prototype.hasOwnProperty.call(SPEED_LIMIT_MPH_KMH, v)) {
    return SPEED_LIMIT_MPH_KMH[v]
  }
  // Also accept integer-like floats (30.0)
  const nearestKey = Math.round(v)
  if (
    Math.abs(v - nearestKey) < 1e-9 &&
    Object.prototype.hasOwnProperty.call(SPEED_LIMIT_MPH_KMH, nearestKey)
  ) {
    return SPEED_LIMIT_MPH_KMH[nearestKey]
  }
  const kmh = v * MI_KM
  return Math.round(kmh / 5) * 5
}

export const IN_M = 0.0254
export const FT_M = 0.3048
export const YD_M = 0.9144
export const CUP_L = 0.2365882365
/** FDA Nutrition Facts serving cup ≈ 240 ml */
export const CUP_L_FDA = 0.24
export const CUP_L_METRIC = 0.25
/** UK gas mark → °C (¼≈110, ½≈120, 1=140 … 9=240; mark 3=160). */
export const GAS_MARK_C = {
  0.25: 110,
  0.5: 120,
  1: 140,
  2: 150,
  3: 160,
  4: 180,
  5: 190,
  6: 200,
  7: 220,
  8: 230,
  9: 240,
}
export const METRIC_TONNE_KG = 1000
export const MPG_L100_US = 235.214583
export const MPG_L100_UK = 282.4809363
export const TBSP_L = 0.01478676478125
export const TSP_L = 0.00492892159375
export const PINT_L_US = 0.473176473
export const QUART_L_US = 0.946352946
/** @deprecated US pint alias */
export const PINT_L = PINT_L_US
/** @deprecated US quart alias */
export const QUART_L = QUART_L_US
export const PINT_L_UK = 0.56826125
export const QUART_L_UK = 1.1365225
export const FL_OZ_ML_UK = 28.4130625
export const STONE_KG = 6.35029318
export const SHORT_TON_KG = 907.18474
export const LONG_TON_KG = 1016.0469088
export const ACRE_M2 = 4046.8564224
export const SQFT_M2 = 0.09290304
/** sq ft per m² — price/sq ft → price/m² multiply by this */
export const SQFT_PER_M2 = 10.7639104
export const PSI_KPA = 6.894757293
export const HP_KW = 0.745699872
export const KN_KMH = 1.852

const FX_CACHE_KEY = 'cametric.fx.usd.v1'
export const FX_API_URL = 'https://open.er-api.com/v6/latest/USD'
/** Free no-key FX fallbacks. Primary er-api (includes TWD); frankfurter.dev secondary. */
export const FX_API_FALLBACKS = [
  FX_API_URL,
  'https://api.frankfurter.dev/v1/latest?base=USD',
]

/** Daily FX cache (~24h). */
export const FX_STALE_MS = 24 * 60 * 60 * 1000

/** US men's shoe → EU / CN (no US+33 hack). */
export const US_MEN_SHOE_EU = {
  6: 39,
  6.5: 39.5,
  7: 40,
  7.5: 40.5,
  8: 41,
  8.5: 42,
  9: 42.5,
  9.5: 43,
  10: 44,
  10.5: 44.5,
  11: 45,
  11.5: 45.5,
  12: 46,
  13: 47,
}

/** US women's shoe → EU / CN. Spec example US 8 → 39. */
export const US_WOMEN_SHOE_EU = {
  5: 35.5,
  5.5: 36,
  6: 36.5,
  6.5: 37,
  7: 37.5,
  7.5: 38,
  8: 39,
  8.5: 39.5,
  9: 40,
  9.5: 40.5,
  10: 41,
  11: 42,
}

/** UK (unisex/men-leaning) shoe → EU / CN. */
export const UK_SHOE_EU = {
  3: 35.5,
  4: 37,
  5: 38,
  6: 39,
  6.5: 40,
  7: 40.5,
  8: 42,
  9: 43,
  10: 44.5,
  11: 46,
}

/** US / generic dress "Size N" → CN numeric + S/M/L band. Size 4 → M. */
export const US_DRESS_SIZE = {
  0: { cn: 155, band: 'XS' },
  2: { cn: 160, band: 'S' },
  4: { cn: 165, band: 'M' },
  6: { cn: 170, band: 'M' },
  8: { cn: 175, band: 'L' },
  10: { cn: 180, band: 'L' },
  12: { cn: 185, band: 'XL' },
  14: { cn: 190, band: 'XL' },
  16: { cn: 195, band: 'XXL' },
}

/** Locales that group thousands with a space (fr, …). */
export function usesSpaceThousands(locale) {
  const x = String(locale || '')
    .toLowerCase()
    .replace(/_/g, '-')
  if (!x) return false
  if (x === 'fr' || x.startsWith('fr-')) return true
  if (x === 'ru' || x.startsWith('ru-')) return true
  if (x === 'sv' || x.startsWith('sv-')) return true
  if (x === 'nb' || x.startsWith('nb-') || x === 'nn' || x.startsWith('nn-')) return true
  return false
}

export function formatNumber(n, digits, localeOrOptions) {
  if (!Number.isFinite(n)) return '—'
  const opts = typeof localeOrOptions === 'object' && localeOrOptions ? localeOrOptions : null
  const locale =
    typeof localeOrOptions === 'string'
      ? localeOrOptions
      : opts?.numberLocale || opts?.lang || opts?.locale || ''
  const keepTrailingZeros = !!opts?.keepTrailingZeros
  const abs = Math.abs(n)
  let d
  if (digits != null) d = digits
  // R12 #4: integer part ≥1000 → no decimals; smaller → sensible sig digits
  else if (abs >= 1000) d = 0
  else if (abs >= 100) d = 1
  else if (abs >= 10) d = 2
  else if (abs >= 1) d = 2
  else if (abs >= 0.1) d = 2
  else if (abs >= 0.01) d = 3
  else d = 4
  let fixed = Number(n).toFixed(d)
  // Only strip fractional trailing zeros — never eat integer zeros (50000 → 5).
  // Road-sign miles keep one decimal including `.0` (R13 #6: 5 miles → 8.0 km).
  if (d > 0 && !keepTrailingZeros) {
    fixed = fixed.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
  }
  const [whole, frac] = fixed.split('.')
  const sign = whole.startsWith('-') ? '-' : ''
  const digitsOnly = whole.replace('-', '')
  const space = locale ? usesSpaceThousands(locale) : false
  const eu = locale ? usesDotThousands(locale) : false
  const sep = space ? ' ' : eu ? '.' : ','
  const grouped = digitsOnly.replace(/\B(?=(\d{3})+(?!\d))/g, sep)
  if (frac != null && frac.length) {
    return `${sign}${grouped}${eu || space ? ',' : '.'}${frac}`
  }
  return `${sign}${grouped}`
}

const UNICODE_FRAC = {
  '½': 0.5,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '¼': 0.25,
  '¾': 0.75,
  '⅛': 0.125,
  '⅜': 0.375,
  '⅝': 0.625,
  '⅞': 0.875,
}

/** Capture group for quantities (ranges first; EU dot-thousands before bare decimals). */
export const NUMBER_CAPTURE =
  '(-?(?:\\d+(?:\\.\\d+)?\\s*[-–—]\\s*\\d+(?:\\.\\d+)?|\\d{1,3}(?:\\.\\d{3})+,\\d+|\\d{1,3}(?:\\.\\d{3})+|\\d{1,3}(?:,\\d{2})+,\\d{3}(?:\\.\\d+)?|\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+(?:[.,]\\d+)?|\\d+[\\u00bc-\\u00be\\u2150-\\u215e]|\\d+(?:[.,]\\d+)?(?:\\s+\\d+/\\d+)?|\\d+/\\d+|[\\u00bc-\\u00be\\u2150-\\u215e]))'

/** Parse decimals, thousands separators, unicode/ascii fractions, mixed numbers, EU decimals.
 * Ranges return the midpoint for numeric callers; use parseQuantity for span metadata.
 */
export function parseNumber(raw, options = {}) {
  const q = parseQuantity(raw, options)
  return q ? q.value : null
}

/** Locales where '.' groups thousands and ',' is decimal (de, pt-BR, vi, id, …). */
export function usesDotThousands(localeOrRegion = '') {
  const x = String(localeOrRegion || '').toLowerCase()
  // Empty → OCR price-tag legacy (₫50.000 / EU tags); English regions never.
  if (!x) return true
  // English US/UK/CA/AU/NZ — '.' is always a decimal point
  if (/^(en|en-us|en-gb|en-ca|en-au|en-nz|us|uk|gb|ca|au|nz)\b/.test(x)) return false
  // R16: bare `fr` / `de` (and other decimal-comma locales) treat 2.500 as thousands
  if (
    /^(de|fr|nl|es|it|pt|pt-br|vi|id|id-id|pl|cs|sk|hu|ro|tr|da|sv|nb|nn|fi|hr|sl|lt|lv|et|bg)\b/.test(
      x,
    )
  ) {
    return true
  }
  if (/^(de|fr|es|pt|vi|id|nl)-/.test(x)) return true
  return false
}

/** True when '.' is an ambiguous decimal vs EU-thousands lookalike (English OCR). */
export function isEnglishNumberLocale(localeOrRegion = '') {
  const x = String(localeOrRegion || '').toLowerCase()
  if (!x) return false
  return /^(en|en-us|en-gb|en-ca|en-au|en-nz|us|uk|gb|au|nz)\b/.test(x)
}

/** @returns {{ value:number, min:number, max:number, isRange:boolean } | null} */
export function parseQuantity(raw, options = {}) {
  if (raw == null) return null
  let s = String(raw).trim()
  if (!s) return null

  const done = (n, isRange = false, min = n, max = n) =>
    Number.isFinite(n) ? { value: n, min, max, isRange } : null

  // Glued mixed unicode: 1½ / 2½ before splitting fractions into spaces
  {
    const glued = s.match(new RegExp(`^(-?\\d+)([${Object.keys(UNICODE_FRAC).join('')}])$`))
    if (glued && UNICODE_FRAC[glued[2]] != null) {
      const n = Number(glued[1]) + UNICODE_FRAC[glued[2]]
      return done(n)
    }
  }
  for (const [ch, val] of Object.entries(UNICODE_FRAC)) {
    if (s === ch) return { value: val, min: val, max: val, isRange: false }
    s = s.replace(new RegExp(ch, 'g'), ` ${val} `)
  }
  s = s.replace(/\s+/g, ' ').trim()

  const locale = options.numberLocale || options.locale || options.lang || options.srcConfig || ''
  const dotThousands = options.dotThousands != null
    ? !!options.dotThousands
    : usesDotThousands(locale)

  // Narrow / thin / regular space thousands: 1 990 / 1 990 (hu)
  let m = s.match(/^(-?\d{1,3}(?:[ \u00a0\u202f\u2009]\d{3})+)(?:[,.](\d+))?$/)
  if (m) {
    const whole = m[1].replace(/[ \u00a0\u202f\u2009]/g, '')
    return done(Number(m[2] != null ? `${whole}.${m[2]}` : whole))
  }
  // EU thousands + decimal comma: 1.299,00 / 2.500,50 (always)
  m = s.match(/^(-?\d{1,3}(?:\.\d{3})+),(\d+)$/)
  if (m) {
    const whole = m[1].replace(/\./g, '')
    return done(Number(`${whole}.${m[2]}`))
  }
  // Dot-thousands only in decimal-comma locales: 50.000 / 2.500
  // US/UK/CA English: 2.500 means 2.5, not 2500.
  m = s.match(/^(-?\d{1,3}(?:\.\d{3})+)$/)
  if (m && dotThousands) {
    return done(Number(m[1].replace(/\./g, '')))
  }
  // Indian grouping (lakhs): 1,25,000 / 12,34,567.89 (before US thousands)
  m = s.match(/^(-?\d{1,3}(?:,\d{2})+,\d{3})(?:\.(\d+))?$/)
  if (m) {
    const whole = m[1].replace(/,/g, '')
    return done(Number(m[2] != null ? `${whole}.${m[2]}` : whole))
  }
  // US thousands: 1,200 or 1,200.5
  m = s.match(/^(-?\d{1,3}(?:,\d{3})+)(?:\.(\d+))?$/)
  if (m) {
    const whole = m[1].replace(/,/g, '')
    return done(Number(m[2] != null ? `${whole}.${m[2]}` : whole))
  }
  // European decimal comma without thousands: 19,99 / 12,5
  m = s.match(/^(-?\d+),(\d+)$/)
  if (m) {
    return done(Number(`${m[1]}.${m[2]}`))
  }

  // strip remaining thousands commas for mixed/fraction/range paths
  const compact = s.replace(/,/g, '')
  // mixed: 1 1/2 or 1-1/2
  m = compact.match(/^(-?\d+)(?:\s+|-)(\d+)\s*\/\s*(\d+)$/)
  if (m) {
    const whole = Number(m[1])
    const num = Number(m[2])
    const den = Number(m[3])
    if (den) {
      const n = whole + (Math.sign(whole) || 1) * (num / den)
      return done(n)
    }
  }
  m = compact.match(/^(-?\d+)\s*\/\s*(\d+)$/)
  if (m) {
    const den = Number(m[2])
    if (den) return done(Number(m[1]) / den)
  }
  // range: 2-3 / 10-12
  m = compact.match(/^(-?\d+(?:\.\d+)?)\s*[-–—]\s*(-?\d+(?:\.\d+)?)$/)
  if (m) {
    const a = Number(m[1])
    const b = Number(m[2])
    if (Number.isFinite(a) && Number.isFinite(b)) {
      const lo = Math.min(a, b)
      const hi = Math.max(a, b)
      return done((lo + hi) / 2, true, lo, hi)
    }
  }
  const n = Number.parseFloat(compact)
  return done(n)
}

export function sourceCurrency(srcConfig) {
  const c = String(srcConfig || 'US').toUpperCase()
  if (c === 'UK' || c === 'GB' || c === 'GBP') return 'GBP'
  if (c === 'CA' || c === 'CAD') return 'CAD'
  if (c === 'AU' || c === 'AUD') return 'AUD'
  return 'USD'
}

/**
 * Auto FX source only for real US/CA/UK context:
 * - user manually picked US / CA / UK region, or
 * - locale / timezone clearly indicates US / CA / UK.
 * AUTO’s default unit region “US” alone is not enough (es-MX / de / ja / … stay manual).
 */
export function shouldAutoSourceCurrency(srcConfig, options = {}) {
  const region = String(srcConfig || options.region || '').toUpperCase()
  const manualSrc = String(options.manualSrc || options.manualRegion || '').toUpperCase()
  if (manualSrc && manualSrc !== 'AUTO') {
    return ['US', 'UK', 'CA', 'GB', 'USD', 'CAD', 'GBP', 'IMP'].includes(manualSrc)
  }

  // Territories: never auto currency (GU/KY/JE/…); only US50+DC / CA / UK mainland.
  // ISO from GPS/IP; also honor explicit territory flag.
  const locCountry = String(
    options.locationCountry || options.country || options.ipCountry || '',
  )
    .toUpperCase()
    .trim()
  if (options.locationTerritory === true || options.territory === true) return false
  // Inline ISO set so engine does not import region graph (keep currency gate local)
  if (
    /^(GU|VI|MP|AS|FK|SH|JE|GG|IM|KY|AI|MS|TC|PR|VG|IO|GI|BM|PN|UM|XQ|XA)$/.test(locCountry)
  ) {
    return false
  }

  // R19: GPS/IP location wins over lang/tz when present
  const loc = String(options.locationRegion || options.geoRegion || '').toUpperCase()
  if (loc === 'OTHER' || loc === 'OUTSIDE') return false
  if (loc === 'US' || loc === 'UK' || loc === 'CA' || loc === 'GB') return true

  const langBag = []
  if (options.lang) langBag.push(options.lang)
  if (options.numberLocale) langBag.push(options.numberLocale)
  if (Array.isArray(options.languages)) langBag.push(...options.languages)
  for (const raw of langBag) {
    const l = String(raw || '')
      .toLowerCase()
      .replace(/_/g, '-')
    if (!l) continue
    if (l === 'en-us' || l.startsWith('en-us')) return true
    if (l === 'en-ca' || l.startsWith('en-ca') || l.startsWith('fr-ca')) return true
    if (l === 'en-gb' || l.startsWith('en-gb') || l === 'en-uk' || l.startsWith('en-uk')) return true
  }

  const tz = String(options.timeZone || '')
  if (/London|Edinburgh|Dublin|Isle_of_Man|Jersey|Guernsey/i.test(tz)) return true
  if (
    /Toronto|Vancouver|Montreal|Edmonton|Winnipeg|Halifax|America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina)/i.test(
      tz,
    )
  ) {
    return true
  }
  if (
    /New_York|Chicago|Los_Angeles|Denver|Phoenix|America\/(New_York|Chicago|Los_Angeles|Denver|Phoenix|Detroit|Indiana|Kentucky|Boise|Anchorage|Honolulu|Juneau|Adak)/i.test(
      tz,
    )
  ) {
    return true
  }

  // Explicit resolved region only when caller marked autoCurrencyRegion / USCAUK context
  if (options.forceRegionAuto && ['US', 'UK', 'CA', 'GB'].includes(region)) return true
  return false
}

/**
 * R16: occasion / industry AUTO uses the same US/CA/UK region gate as currency.
 * Elsewhere: manual industry only (no AUTO, no text inferOccasion until picked).
 */
export function shouldAutoOccasion(srcConfig, options = {}) {
  return shouldAutoSourceCurrency(srcConfig, options)
}

/** True when unit/occasion AUTO + bare-imperial inference are allowed (US/CA/UK context). */
export function isUscaukContext(options = {}) {
  const manual = options.manualSrc ?? options.manualRegion
  const region = String(options.srcConfig || options.region || '').toUpperCase()
  // R19 GPS/IP: explicit OTHER is never USCAUK (even with en-US lang/tz).
  const loc = String(options.locationRegion || options.geoRegion || '').toUpperCase()
  if (loc === 'OTHER' || loc === 'OUTSIDE') return false
  if (
    (loc === 'US' || loc === 'UK' || loc === 'CA' || loc === 'GB') &&
    (!manual || String(manual).toUpperCase() === 'AUTO')
  ) {
    return true
  }
  // Legacy/test callers pass only srcConfig:'US'|'UK'|'CA' (manualSrc omitted) — treat as USCAUK.
  // App always passes manualSrc ('AUTO' or picked); AUTO alone does not unlock (needs lang/tz).
  if (
    manual == null &&
    (region === 'US' || region === 'UK' || region === 'CA' || region === 'GB')
  ) {
    return true
  }
  return shouldAutoOccasion(options.srcConfig || options.region, options)
}

/**
 * Resolve industryMode + occasion under the R16 region gate.
 * - US/CA/UK: industry `auto` + text inferOccasion allowed (UI shows industry)
 * - elsewhere (fix16 no-occasion): force `off`, ignore prefs/manual industry, no occasion
 */
export function resolveIndustryAndOccasion(options = {}) {
  const autoOk = isUscaukContext(options)
  if (!autoOk) {
    return {
      industryMode: 'off',
      occasion: null,
      auto: false,
      autoAllowed: false,
      hideIndustryUi: true,
    }
  }
  const rawMode = String(options.industryMode ?? 'auto').toLowerCase().trim()
  const mode = !rawMode || rawMode === 'none' ? 'auto' : rawMode === 'off' ? 'auto' : rawMode
  let occasion = options.occasion || null
  if (!occasion) {
    occasion = mode === 'auto' ? inferOccasion(options.text || '', 'auto') : inferOccasion('', mode)
  }
  return {
    industryMode: mode,
    occasion,
    auto: mode === 'auto',
    autoAllowed: true,
    hideIndustryUi: false,
  }
}

/**
 * Outside US/CA/UK: gal/cup/pint defaults are US customary (explicit imperial only path).
 */
export function liquidDefaultsForContext(options = {}) {
  if (isUscaukContext(options)) {
    const region = String(options.srcConfig || 'US').toUpperCase()
    return regionPreset(region)
  }
  return REGION_PRESETS.US
}

/** Units that are already metric — never "convert" outside USCAUK (identity / drop bubbles). */
const METRIC_PASS_UNITS = new Set([
  'km_h',
  'kmh',
  'kph',
  'ml',
  'litre',
  'liter',
  'm',
  'metre',
  'meter',
  'celsius',
  'tonne',
  'metric_ton',
  'metric_tonne',
])

/**
 * Explicit imperial tokens allowed outside US/CA/UK (R16 supplement 2).
 * Bare °F / bare speed / sign digits / place+number are NOT explicit.
 */
const EXPLICIT_IMPERIAL_UNITS = new Set([
  'lb',
  'oz',
  'fl_oz',
  'ft',
  'in',
  'height_in',
  'lumber_in',
  'mi',
  'mile',
  'miles',
  'mph',
  'fahrenheit',
  'gal',
  'pint',
  'quart',
  'cup',
  'tsp',
  'tbsp',
  'yd',
  'yard',
  'stone',
  'short_ton',
  'long_ton',
  'ton',
  'mpg',
  'psi',
  'kn',
  'gas_mark',
  'acre',
  'acres',
  'sq_ft',
])

/**
 * Outside US/CA/UK: keep only hits with an explicit imperial token (or non-unit money).
 * Drops bare temp/speed/sign inference; metric units stay filtered elsewhere.
 */
export function isExplicitImperialHit(hit, text = '') {
  if (!hit) return false
  if (
    hit.kind === 'currency' ||
    hit.kind === 'price_per_weight' ||
    hit.kind === 'price_per_volume' ||
    hit.kind === 'price_per_metric' ||
    hit.kind === 'apparel'
  ) {
    return true
  }
  const unit = String(hit.unit || '')
  if (METRIC_PASS_UNITS.has(unit)) return false
  if (unit === 'temp_bare' || unit === 'oven_temp_bare' || unit === 'speed_limit') return false
  if (hit.placeDistance) return false
  if (EXPLICIT_IMPERIAL_UNITS.has(unit)) return true
  // Raw text must show a clear imperial token for ambiguous leftovers
  const raw = String(hit.raw || '')
  return /(?:lbs?|oz|fl\.?\s*oz|ft|feet|foot|in(?:ch(?:es)?)?|mi(?:les?)?|mph|°\s*F\b|℉|Fahrenheit|\bgals?|cups?|tsps?|tbsps?|yards?|psi|mpg|acres?|sq\.?\s*ft)\b/i.test(
    raw,
  )
}

/** Filter analyzeText hits for non-USCAUK: explicit imperial only. */
export function filterHitsForRegionPolicy(hits, text, options = {}) {
  if (isUscaukContext(options)) return hits
  return hits.filter((h) => isExplicitImperialHit(h, text))
}

/**
 * OTHER + no manual source: default to the geolocated country's local currency
 * when that code is on the supported source list. Missing geo / unsupported
 * tender → null (caller stays OFF; never guess USD). Territories stay manual.
 */
export function otherGeoSourceCurrency(options = {}) {
  if (options.locationTerritory === true || options.territory === true) return null
  const locCountry = String(
    options.locationCountry || options.country || options.ipCountry || '',
  )
    .toUpperCase()
    .trim()
  if (!locCountry) return null
  if (
    /^(GU|VI|MP|AS|FK|SH|JE|GG|IM|KY|AI|MS|TC|PR|VG|IO|GI|BM|PN|UM|XQ|XA|XS|XR|XP|XG)$/.test(
      locCountry,
    )
  ) {
    return null
  }
  // Mainland US/CA/UK keep their own auto-source path.
  if (locCountry === 'US' || locCountry === 'CA' || locCountry === 'GB' || locCountry === 'UK') {
    return null
  }
  const loc = String(options.locationRegion || options.geoRegion || '').toUpperCase()
  if (loc === 'US' || loc === 'UK' || loc === 'CA' || loc === 'GB') return null
  return countryLocalCurrency(locCountry)
}

/**
 * Resolve FX source: manual picker wins; else US/CA/UK auto; else OTHER geo
 * local currency when supported; else OFF (no FX).
 * @returns {{ source: string, lock: boolean, auto: boolean }}
 */
export function resolveFxSourceOptions(options = {}) {
  const manual = String(options.manualSourceCurrency || options.sourceCurrencyConfig || 'OFF').toUpperCase()
  if (manual && manual !== 'OFF') {
    return { source: manual, lock: true, auto: false }
  }
  const region = String(options.srcConfig || '').toUpperCase()
  if (shouldAutoSourceCurrency(region, options)) {
    // Prefer region when known; otherwise derive from locale/tz signals
    let srcRegion = region
    if (!['US', 'UK', 'CA', 'GB'].includes(srcRegion)) {
      const langBag = [options.lang, ...(Array.isArray(options.languages) ? options.languages : [])]
        .map((x) => String(x || '').toLowerCase().replace(/_/g, '-'))
      if (langBag.some((l) => l.includes('-gb') || l === 'en-uk')) srcRegion = 'UK'
      else if (langBag.some((l) => l.includes('-ca') || l.startsWith('fr-ca'))) srcRegion = 'CA'
      else srcRegion = 'US'
      const tz = String(options.timeZone || '')
      if (/London|Edinburgh|Dublin/i.test(tz)) srcRegion = 'UK'
      else if (/Toronto|Vancouver|Montreal|Edmonton|Winnipeg|Halifax|America\/(Toronto|Vancouver)/i.test(tz))
        srcRegion = 'CA'
    }
    return { source: sourceCurrency(srcRegion), lock: false, auto: true }
  }
  const geo = otherGeoSourceCurrency(options)
  if (geo) return { source: geo, lock: true, auto: false }
  return { source: 'OFF', lock: true, auto: false }
}

/** Region presets: US (US liquid), UK (imperial), CA (imperial liquid + CAD). */
export const REGION_PRESETS = {
  US: { gallon: 'US', pint: 'US', flOz: 'US', cup: 'US', currency: 'USD', label: 'US', mpg: 'US', ton: 'short', tempBare: 'F' },
  UK: { gallon: 'UK', pint: 'UK', flOz: 'UK', cup: 'metric', currency: 'GBP', label: 'UK', mpg: 'UK', ton: 'long', tempBare: 'C' },
  CA: { gallon: 'UK', pint: 'UK', flOz: 'UK', cup: 'metric', currency: 'CAD', label: 'CA', mpg: 'UK', ton: 'short', tempBare: 'C' },
}

export function regionPreset(srcConfig) {
  const c = String(srcConfig || 'US').toUpperCase()
  if (c === 'UK' || c === 'GB' || c === 'GBP' || c === 'IMP') return REGION_PRESETS.UK
  if (c === 'CA' || c === 'CAD') return REGION_PRESETS.CA
  return REGION_PRESETS.US
}

/**
 * Auto region priority (R19):
 * manual src (not AUTO) > GPS/IP locationRegion > £ / C$ in text > lang > timezone.
 * Returns 'US' | 'UK' | 'CA' | 'OTHER'.
 * Legacy callers without location: lang/tz miss still default US (unit preset only);
 * USCAUK gate uses shouldAutoSourceCurrency / locationRegion separately.
 */
export function inferRegionPreset({
  manualSrc = 'AUTO',
  text = '',
  lang = '',
  languages = null,
  timeZone = '',
  locationRegion = '',
  geoRegion = '',
} = {}) {
  const man = String(manualSrc || 'AUTO').toUpperCase()
  if (man && man !== 'AUTO') {
    if (man === 'UK' || man === 'GB' || man === 'GBP') return 'UK'
    if (man === 'CA' || man === 'CAD') return 'CA'
    if (man === 'US' || man === 'USD') return 'US'
    return 'OTHER'
  }

  const loc = String(locationRegion || geoRegion || '').toUpperCase()
  if (loc === 'UK' || loc === 'GB') return 'UK'
  if (loc === 'CA') return 'CA'
  if (loc === 'US') return 'US'
  if (loc === 'OTHER' || loc === 'OUTSIDE') return 'OTHER'

  const t = String(text || '')
  if (/£|\bGBP\b|\bUK\b/i.test(t)) return 'UK'
  if (/C\$|CA\$|\bCAD\b|\bCanada\b/i.test(t)) return 'CA'

  // Prefer navigator.languages / lang region tags over timezone (en-GB > America/New_York).
  const langList = []
  if (Array.isArray(languages)) langList.push(...languages)
  if (lang) langList.push(lang)
  for (const raw of langList) {
    const l = String(raw || '').toLowerCase().replace('_', '-')
    if (l === 'en-gb' || l.startsWith('en-gb') || l === 'en-uk' || l.endsWith('-gb')) return 'UK'
    if (l === 'en-ca' || l.startsWith('en-ca') || l.endsWith('-ca')) return 'CA'
    if (l === 'en-us' || l.startsWith('en-us') || l.endsWith('-us')) return 'US'
  }

  const tz = String(timeZone || '')
  try {
    const resolved =
      tz ||
      (typeof Intl !== 'undefined'
        ? Intl.DateTimeFormat().resolvedOptions().timeZone || ''
        : '')
    if (/London|Edinburgh|Dublin|Isle_of_Man|Jersey|Guernsey/i.test(resolved)) return 'UK'
    if (/Toronto|Vancouver|Montreal|Edmonton|Winnipeg|Halifax|America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina)/i.test(resolved))
      return 'CA'
    if (
      /New_York|Chicago|Los_Angeles|Denver|Phoenix|America\/(New_York|Chicago|Los_Angeles|Denver|Phoenix|Detroit|Indiana|Kentucky|Boise|Anchorage|Honolulu|Juneau|Adak)/i.test(
        resolved,
      )
    ) {
      return 'US'
    }
  } catch {
    /* ignore */
  }
  // Unit-preset default for unknown locale (gate still requires USCAUK signals)
  return 'US'
}

function nearestTable(table, size) {
  if (table[size] != null) return table[size]
  if (table[String(size)] != null) return table[String(size)]
  const keys = Object.keys(table)
    .map(Number)
    .filter((k) => Number.isFinite(k))
    .sort((a, b) => a - b)
  if (!keys.length) return null
  let best = keys[0]
  let bestDist = Math.abs(size - best)
  for (const k of keys) {
    const d = Math.abs(size - k)
    if (d < bestDist) {
      best = k
      bestDist = d
    }
  }
  return table[best]
}

/** Apparel / shoe lookup — never US+33. */
export function convertUsShoeMen(usSize) {
  const eu = nearestTable(US_MEN_SHOE_EU, Number(usSize))
  if (eu == null) return { eu: null, cn: null, label: `US ${usSize}` }
  return { eu, cn: eu, label: `EU/CN ${eu}` }
}

export function convertUsShoeWomen(usSize) {
  const eu = nearestTable(US_WOMEN_SHOE_EU, Number(usSize))
  if (eu == null) return { eu: null, cn: null, label: `US ${usSize}` }
  return { eu, cn: eu, label: `EU/CN ${eu}` }
}

export function convertUkShoe(ukSize) {
  const eu = nearestTable(UK_SHOE_EU, Number(ukSize))
  if (eu == null) return { eu: null, cn: null, label: `UK ${ukSize}` }
  return { eu, cn: eu, label: `EU/CN ${eu}` }
}

export function convertUsDress(usSize) {
  const row = nearestTable(US_DRESS_SIZE, Number(usSize))
  if (!row) return { cn: null, band: null, label: `Size ${usSize}` }
  return { cn: row.cn, band: row.band, label: `CN ${row.cn} / ${row.band}` }
}

/** Bare US N (Q3) uses women's shoe table so US 8 → 39. */
export function convertUsShoe(usSize) {
  return convertUsShoeWomen(usSize)
}

export function litreLabel(strings) {
  return (strings && strings.unit_sheng) || 'L'
}
export function euCnLabel(strings, eu) {
  const prefix = (strings && strings.apparel_eu_cn) || 'EU/CN'
  return `${prefix} ${eu}`
}
export function dressLabel(strings, cn, band) {
  const cnPrefix = (strings && strings.apparel_cn) || 'CN'
  return `${cnPrefix} ${cn} / ${band}`
}

export function gallonLitres(srcConfigOrCode) {
  const preset = regionPreset(srcConfigOrCode)
  return preset.gallon === 'UK' ? GAL_L_UK : GAL_L_US
}

export function pintLitres(srcConfigOrCode) {
  const preset = regionPreset(srcConfigOrCode)
  return preset.pint === 'UK' ? PINT_L_UK : PINT_L_US
}

export function quartLitres(srcConfigOrCode) {
  const preset = regionPreset(srcConfigOrCode)
  return preset.pint === 'UK' ? QUART_L_UK : QUART_L_US
}

export function flOzMl(srcConfigOrCode) {
  const preset = regionPreset(srcConfigOrCode)
  return preset.flOz === 'UK' ? FL_OZ_ML_UK : FL_OZ_ML
}

export function cupLitres(srcConfigOrCode, options = {}) {
  const text = String(options.text || options.textContext || '')
  // Nutrition Facts / serving size cup → FDA 240 ml; cooking cup stays 236.59 / metric 250
  if (/\b(?:nutrition|serving\s*size|nutrition\s*facts|每日营养|营养成分)\b/i.test(text)) {
    return CUP_L_FDA
  }
  const preset = regionPreset(srcConfigOrCode)
  return preset.cup === 'metric' ? CUP_L_METRIC : CUP_L
}

/** CA paint cans labeled in gallons are typically US gal (US brands); beer/fuel heritage stays imperial. */
export function paintGallonLitres(srcConfigOrCode) {
  const region = String(srcConfigOrCode || '').toUpperCase()
  if (region === 'CA' || region === 'US') return GAL_L_US
  return gallonLitres(srcConfigOrCode)
}

export function mpgFactor(srcConfigOrCode) {
  const preset = regionPreset(srcConfigOrCode)
  return preset.mpg === 'UK' ? MPG_L100_UK : MPG_L100_US
}

export function bareTonUnit(srcConfigOrCode) {
  const preset = regionPreset(srcConfigOrCode)
  return preset.ton === 'long' ? 'long_ton' : 'short_ton'
}

export function bareTempUnit(srcConfigOrCode) {
  const preset = regionPreset(srcConfigOrCode)
  return preset.tempBare === 'C' ? 'celsius' : 'fahrenheit'
}

export function convertUnit(rawValue, unitType, options = {}) {
  const value = Number(rawValue)
  const unit = String(unitType || '').toLowerCase()

  const make = (metricValue, metricUnit, extra = {}) => {
    const obj = {
      value: metricValue,
      unit: metricUnit,
      category: extra.category || 'unknown',
      ...extra,
      toFixed(digits) {
        return Number(this.value).toFixed(digits)
      },
      toString() {
        return `${formatNumber(this.value)} ${this.unit}`
      },
    }
    return obj
  }

  switch (unit) {
    case 'lb':
    case 'lbs':
    case 'pound':
    case 'pounds': {
      const kg = value * LB_KG
      if (Math.abs(kg) >= 0.5) return make(kg, 'kg', { category: 'weight', kg })
      return make(kg * 1000, 'g', { category: 'weight', kg })
    }
    case 'oz':
    case 'ounce':
    case 'ounces': {
      const g = value * OZ_G
      const kg = g / 1000
      if (Math.abs(g) >= 500) return make(kg, 'kg', { category: 'weight', kg })
      return make(g, 'g', { category: 'weight', kg })
    }
    case 'fl_oz':
    case 'floz':
    case 'fl oz': {
      const factor = options.flOzMl != null ? options.flOzMl : flOzMl(options.srcConfig || 'US')
      const ml = value * factor
      if (Math.abs(ml) >= 1000) return make(ml / 1000, 'L', { category: 'volume', ml })
      return make(ml, 'ml', { category: 'volume', ml })
    }
    case 'gal':
    case 'gallon':
    case 'gallons': {
      const factor =
        options.gallonLitres != null
          ? options.gallonLitres
          : gallonLitres(options.srcConfig || 'US')
      const L = value * factor
      return make(L, 'L', { category: 'volume', liters: L, gallonLitres: factor })
    }
    case 'cup':
    case 'cups': {
      const factor = options.cupLitres != null ? options.cupLitres : cupLitres(options.srcConfig || 'US')
      const L = value * factor
      return Math.abs(L) >= 1
        ? make(L, 'L', { category: 'volume', liters: L })
        : make(L * 1000, 'ml', { category: 'volume', liters: L })
    }
    case 'tbsp':
    case 'tablespoon':
    case 'tablespoons': {
      const L = value * TBSP_L
      return make(L * 1000, 'ml', { category: 'volume' })
    }
    case 'tsp':
    case 'teaspoon':
    case 'teaspoons': {
      const L = value * TSP_L
      return make(L * 1000, 'ml', { category: 'volume' })
    }
    case 'pint':
    case 'pints': {
      const L = value * (options.pintLitres != null ? options.pintLitres : pintLitres(options.srcConfig || 'US'))
      return Math.abs(L) >= 1
        ? make(L, 'L', { category: 'volume' })
        : make(L * 1000, 'ml', { category: 'volume' })
    }
    case 'quart':
    case 'quarts': {
      const L = value * (options.quartLitres != null ? options.quartLitres : quartLitres(options.srcConfig || 'US'))
      return Math.abs(L) >= 1
        ? make(L, 'L', { category: 'volume' })
        : make(L * 1000, 'ml', { category: 'volume' })
    }
    case 'stone':
    case 'st': {
      const kg = value * STONE_KG
      return make(kg, 'kg', { category: 'weight', kg })
    }
    case 'short_ton':
    case 'ton':
    case 'tons': {
      const kg = value * SHORT_TON_KG
      return make(kg / 1000, 't', { category: 'weight', kg })
    }
    case 'long_ton': {
      const kg = value * LONG_TON_KG
      return make(kg / 1000, 't', { category: 'weight', kg })
    }
    case 'sq_ft':
    case 'sqft': {
      const m2 = value * SQFT_M2
      return make(m2, 'm²', { category: 'area' })
    }
    case 'acre':
    case 'acres': {
      const m2 = value * ACRE_M2
      return make(m2 / 10000, 'ha', { category: 'area', m2 })
    }
    case 'psi': {
      return make(value * PSI_KPA, 'kPa', { category: 'pressure' })
    }
    case 'mpg': {
      if (value === 0) return make(0, 'L/100km', { category: 'economy' })
      const factor = options.mpgFactor != null ? options.mpgFactor : mpgFactor(options.srcConfig || 'US')
      const l100 = factor / value
      return make(l100, 'L/100km', { category: 'economy' })
    }
    case 'hp': {
      return make(value * HP_KW, 'kW', { category: 'power' })
    }
    case 'kn':
    case 'knot':
    case 'knots': {
      return make(value * KN_KMH, 'km/h', { category: 'speed' })
    }
    case 'fahrenheit':
    case 'f':
    case '°f': {
      const c = ((value - 32) * 5) / 9
      return make(c, '°C', { category: 'temperature' })
    }
    case 'celsius':
    case 'c':
    case '°c':
    case 'temp_bare': {
      // UK/CA bare ° already Celsius — pass through
      return make(value, '°C', { category: 'temperature' })
    }
    case 'litre':
    case 'liter':
    case 'litres':
    case 'liters':
    case 'l': {
      // Already metric — identity (R11: L/l is never LSL)
      if (Math.abs(value) >= 1) return make(value, 'L', { category: 'volume', liters: value, metric: true })
      return make(value * 1000, 'ml', { category: 'volume', liters: value, metric: true })
    }
    case 'ml':
    case 'millilitre':
    case 'milliliter': {
      // Already metric — identity (do not confuse with mi)
      if (Math.abs(value) >= 1000) {
        return make(value / 1000, 'L', { category: 'volume', ml: value, metric: true })
      }
      return make(value, 'ml', { category: 'volume', ml: value, metric: true })
    }
    case 'm':
    case 'metre':
    case 'meter': {
      if (Math.abs(value) < 1) return make(value * 100, 'cm', { category: 'length', meters: value, metric: true })
      return make(value, 'm', { category: 'length', meters: value, metric: true })
    }
    case 'gas_mark': {
      const key = Number(value)
      const exact = GAS_MARK_C[key]
      if (exact != null) return make(exact, '°C', { category: 'temperature', gasMark: key })
      const rounded = Math.round(key)
      const c = GAS_MARK_C[rounded]
      if (c == null) return make(value, 'gas mark', { category: 'temperature' })
      return make(c, '°C', { category: 'temperature', gasMark: rounded })
    }
    case 'km_h':
    case 'kmh':
    case 'kph': {
      // Already metric — identity (R16: never re-convert km/h as mph)
      return make(value, 'km/h', { category: 'speed', metric: true })
    }
    case 'speed_limit': {
      // CA road signs are already km/h; US/UK use posted mph→km/h integer table (R12)
      const region = String(options.srcConfig || '').toUpperCase()
      if (region === 'CA') return make(value, 'km/h', { category: 'speed', metric: true })
      return make(convertSpeedLimitMph(value), 'km/h', { category: 'speed', speedLimit: true })
    }
    case 'tonne':
    case 'metric_ton':
    case 'metric_tonne': {
      // Already SI — identity
      return make(value, 't', { category: 'weight', kg: value * 1000, metric: true })
    }
    case 'g':
    case 'gram':
    case 'grams': {
      // Metric mass — promote to kg when ≥500 g (R17 Limit/Max + unit)
      const kg = value / 1000
      if (Math.abs(value) >= 500) return make(kg, 'kg', { category: 'weight', kg, metric: true })
      return make(value, 'g', { category: 'weight', kg, metric: true })
    }
    case 'kg':
    case 'kilogram':
    case 'kilograms': {
      // Already SI — identity (like tonne); keep bubble so Limit/Max + kg 必换
      return make(value, 'kg', { category: 'weight', kg: value, metric: true })
    }
    case 'mph': {
      // Wind / general mph — precise; do NOT use speed-limit lookup table
      return make(value * MI_KM, 'km/h', { category: 'speed' })
    }
    case 'mi':
    case 'mile':
    case 'miles': {
      // US/UK road-sign miles → km (R12/R13). Round once only:
      // <1000 → 1 decimal; ≥1000 → leave raw for formatNumber integer round (800→1287).
      const km = value * MI_KM
      const region = String(options.srcConfig || '').toUpperCase()
      if (region === 'CA') return make(km, 'km', { category: 'length' })
      if (Math.abs(km) >= 1000) {
        return make(km, 'km', { category: 'length', roadSign: true })
      }
      return make(Math.round(km * 10) / 10, 'km', { category: 'length', roadSign: true })
    }
    case 'yd':
    case 'yard':
    case 'yards': {
      const m = value * YD_M
      return Math.abs(m) >= 0.5
        ? make(m, 'm', { category: 'length' })
        : make(m * 100, 'cm', { category: 'length' })
    }
    case 'ft':
    case 'foot':
    case 'feet': {
      const m = value * FT_M
      return Math.abs(m) >= 0.5
        ? make(m, 'm', { category: 'length' })
        : make(m * 100, 'cm', { category: 'length' })
    }
    case 'in':
    case 'inch':
    case 'inches':
    case 'height_in': {
      const m = value * IN_M
      if (Math.abs(m) >= 0.5) return make(m, 'm', { category: 'length' })
      if (Math.abs(m) >= 0.01) return make(m * 100, 'cm', { category: 'length' })
      return make(m * 1000, 'mm', { category: 'length' })
    }
    case 'lumber_in': {
      // Pair handled in enrichHit (needs both dims)
      const m = value * IN_M
      return make(m * 100, 'cm', { category: 'length' })
    }
    default:
      return make(value, unit || '?', { category: 'unknown' })
  }
}

const MONEY_PREFIX =
  '(?:(?:USD|US\\$|GBP)\\s*|[£$]\\s*)'

const ISO_IMPERIAL_MONEY = `(?:(?:${TARGET_FX_CURRENCIES.join('|')})\\s*|[€¥￥]\\s*)`
const ISO_IMPERIAL_NUM = '(\\d+(?:,\\d{3})*(?:\\.\\d+)?)'

/** Fallback imperial unit-price rules for ISO / euro / yen prefixes. */
function isoImperialUnitPriceRules() {
  const unit = (kind, unitName, unitRe) => ({
    kind,
    unit: unitName,
    sourceHint: null,
    regex: new RegExp(
      `${ISO_IMPERIAL_MONEY}${ISO_IMPERIAL_NUM}\\s*(?:\\/|\\bper\\b)\\s*(?:${unitRe})\\b`,
      'g',
    ),
  })
  return [
    unit('price_per_weight', 'lb', 'lbs?\\.?|pounds?\\b'),
    unit('price_per_weight', 'oz', 'ozs?\\.?|ounces?\\b'),
    unit('price_per_volume', 'gal', 'gals?\\.?|gallons?\\b'),
    unit('price_per_volume', 'pint', 'pints?|pts?\\.?'),
    unit('price_per_volume', 'quart', 'quarts?|qts?\\.?'),
    unit('price_per_volume', 'fl_oz', 'fl\\.?\\s*ozs?\\.?|fluid\\s*ounces?|flozs?'),
    {
      kind: 'price_per_area',
      unit: 'sq_ft',
      sourceHint: null,
      regex: new RegExp(
        `${ISO_IMPERIAL_MONEY}${ISO_IMPERIAL_NUM}\\s*(?:\\/|\\bper\\b)\\s*(?:sq\\.?\\s*fts?\\.?|sqfts?|square\\s*feets?|ft²|ft2)(?![A-Za-z0-9])`,
        'g',
      ),
    },
  ]
}

/**
 * FULL robust regex catalog. More specific patterns first.
 */
export const DETECTION_RULES = [
  // Combined height: 5ft 11in / 5 feet 11 inches
  {
    kind: 'unit',
    unit: 'height_ft_in',
    regex:
      /(\d+)\s*(?:ft\.?|feet)\s*[- ]?\s*(\d+(?:\.\d+)?)\s*(?:in\.?|inches)\b/gi,
    multi: true,
  },
  // 5'11" / 5' 11" / 5’11″ — space after feet mark OK; rejects "it's 5 ' 3"
  {
    kind: 'unit',
    unit: 'height_ft_in',
    regex: /(\d+)['\u2019\u2032]\s*(\d+(?:\.\d+)?)["\u201D\u2033]?/g,
    multi: true,
  },
  // Bare feet mark: 6' / 6′ (R17 外区) — not followed by inches digits
  {
    kind: 'unit',
    unit: 'ft',
    regex: /(\d+(?:\.\d+)?)['\u2019\u2032](?!\s*\d)/g,
  },
  // Bare inches: 12" / 2½" / ½"
  {
    kind: 'unit',
    unit: 'in',
    regex:
      /(?<![\d'\u2019\u2032])(\d+[½¼¾⅓⅔⅛⅜⅝⅞]|\d+(?:\.\d+)?|[½¼¾⅓⅔⅛⅜⅝⅞])["\u201D\u2033](?!\d)/g,
  },
  // Range grocery first: $2-$3/lb · £2-£3/kg → span (not negative) — tight dash, optional repeat symbol
  {
    kind: 'price_per_weight',
    unit: 'lb',
    sourceHint: 'USD',
    regex:
      /(?:(?:USD|US\$)\s*|\$\s*)(\d+(?:\.\d+)?)\s*[-–—]\s*(?:(?:USD|US\$)\s*|\$\s*)?(\d+(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:lbs?\.?|pounds?)\b/gi,
    rangePair: true,
  },
  // Bare $ ranges (no /lb): $5-10 · $5–$10
  {
    kind: 'currency',
    unit: 'USD',
    sourceHint: 'USD',
    rangePair: true,
    regex:
      /(?:(?:USD|US\$)\s*|\$\s*)(\d+(?:\.\d+)?)\s*[-–—]\s*(?:(?:USD|US\$)\s*|\$\s*)?(\d+(?:\.\d+)?)(?!\s*(?:\/|\bper\b))/gi,
  },
  {
    kind: 'price_per_weight',
    unit: 'lb',
    sourceHint: 'GBP',
    regex:
      /(?:(?:GBP)\s*|£\s*)(\d+(?:\.\d+)?)\s*[-–—]\s*(?:(?:GBP)\s*|£\s*)?(\d+(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:lbs?\.?|pounds?)\b/gi,
    rangePair: true,
  },
  {
    kind: 'price_per_metric',
    unit: 'kg',
    sourceHint: 'GBP',
    regex:
      /(?:(?:GBP)\s*|£\s*)(\d+(?:\.\d+)?)\s*[-–—]\s*(?:(?:GBP)\s*|£\s*)?(\d+(?:\.\d+)?)\s*(?:\/|\bper\b)\s*kg\b/gi,
    rangePair: true,
  },
  {
    kind: 'price_per_metric',
    unit: 'kg',
    sourceHint: 'USD',
    regex:
      /(?:(?:USD|US\$)\s*|\$\s*)(\d+(?:\.\d+)?)\s*[-–—]\s*(?:(?:USD|US\$)\s*|\$\s*)?(\d+(?:\.\d+)?)\s*(?:\/|\bper\b)\s*kg\b/gi,
    rangePair: true,
  },
  {
    kind: 'price_per_metric',
    unit: 'kg',
    sourceHint: 'EUR',
    regex:
      /(?:(?:EUR)\s*|€\s*)(\d+(?:\.\d+)?)\s*[-–—]\s*(?:(?:EUR)\s*|€\s*)?(\d+(?:\.\d+)?)\s*(?:\/|\bper\b)\s*kg\b/gi,
    rangePair: true,
  },
  {
    kind: 'price_per_metric',
    unit: 'L',
    sourceHint: 'GBP',
    regex:
      /(?:(?:GBP)\s*|£\s*)(\d+(?:\.\d+)?)\s*[-–—]\s*(?:(?:GBP)\s*|£\s*)?(\d+(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:L|l|litres?|liters?)\b/gi,
    rangePair: true,
  },
  {
    kind: 'price_per_metric',
    unit: 'kg',
    sourceHint: null,
    regex:
      /(?:(?:CAD|CA\$|C\$|AUD|A\$|MXN|HK\$|NT\$|S\$|R\$|CHF|CNY|JPY|BRL|INR|PLN|HUF)\s*|[¥￥₹]\s*)(\d+(?:\.\d+)?)\s*[-–—]\s*(?:(?:CAD|CA\$|C\$|AUD|A\$|MXN|HK\$|NT\$|S\$|R\$|CHF|CNY|JPY|BRL|INR|PLN|HUF)\s*|[¥￥₹]\s*)?(\d+(?:\.\d+)?)\s*(?:\/|\bper\b)\s*kg\b/gi,
    rangePair: true,
  },
  // Price per weight / volume — multi-currency
  {
    kind: 'price_per_weight',
    unit: 'lb',
    sourceHint: 'USD',
    regex:
      /(?:(?:USD|US\$)\s*|\$\s*)(\d+(?:,\d{3})*(?:\.\d+)?|\d+\/\d+)\s*(?:\/|\bper\b)\s*(?:lbs?\.?|pounds?)\b/gi,
  },
  // fr-CA / EU: 2,99 $/lb · 2,99$/lb (suffix $ before /lb)
  {
    kind: 'price_per_weight',
    unit: 'lb',
    sourceHint: 'CAD',
    numberLocale: 'fr-CA',
    regex:
      /(\d{1,3}(?:\s\d{3})*,\d+|\d+,\d+)\s*\$\s*(?:\/|\bper\b)\s*(?:lbs?\.?|pounds?)\b/gi,
  },
  {
    kind: 'price_per_weight',
    unit: 'lb',
    sourceHint: 'GBP',
    regex:
      /(?:GBP\s*|£\s*)(\d+(?:,\d{3})*(?:\.\d+)?|\d+\/\d+)\s*(?:\/|\bper\b)\s*(?:lbs?\.?|pounds?)\b/gi,
  },
  {
    kind: 'price_per_weight',
    unit: 'lb',
    sourceHint: 'CAD',
    regex:
      /(?:CAD\s*|CA\$\s*|C\$\s*)(\d{1,3}(?:\.\d{3})+,\d+|\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:lbs?\.?|pounds?)\b/gi,
  },
  // US/CA cents per lb: 79¢/lb
  {
    kind: 'price_per_weight',
    unit: 'lb',
    sourceHint: 'USD',
    scale: 0.01,
    regex: /(\d+(?:[.,]\d+)?)\s*(?:¢|cents?)\s*(?:\/|\bper\b)\s*(?:lbs?\.?|pounds?)\b/gi,
  },
  // Bare cents: 99¢ (¢ is non-word — avoid \\b after it)
  // R19: do not treat `454 ¢g` / `¢g` as money (grams OCR junk)
  {
    kind: 'currency',
    unit: 'USD',
    sourceHint: 'USD',
    scale: 0.01,
    regex: /(\d+(?:[.,]\d+)?)\s*(?:¢|cents?(?![A-Za-z]))(?!\s*(?:\/|\bper\b|g\b))/gi,
  },
  {
    kind: 'price_per_weight',
    unit: 'lb',
    sourceHint: 'AUD',
    regex:
      /(?:AUD\s*|A\$\s*|AU\$\s*)(\d{1,3}(?:\.\d{3})+,\d+|\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:lbs?\.?|pounds?)\b/gi,
  },
  {
    kind: 'price_per_weight',
    unit: 'oz',
    sourceHint: 'USD',
    regex:
      /(?:(?:USD|US\$)\s*|\$\s*)(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:ozs?\.?|ounces?)\b/gi,
  },
  {
    kind: 'price_per_volume',
    unit: 'gal',
    sourceHint: 'USD',
    regex:
      /(?:(?:USD|US\$)\s*|\$\s*)(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:gals?\.?|gallons?)\b/gi,
  },
  {
    kind: 'price_per_volume',
    unit: 'gal',
    sourceHint: 'GBP',
    regex:
      /(?:GBP\s*|£\s*)(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:gals?\.?|gallons?)\b/gi,
  },
  // Price per area — $/sq ft → /m² (CAD/CA $ before bare $; before bare currency)
  {
    kind: 'price_per_area',
    unit: 'sq_ft',
    sourceHint: 'CAD',
    regex:
      /(?:CAD\s*|CA\s*\$\s*|CA\$\s*|C\$\s*)(\d{1,3}(?:\.\d{3})+,\d+|\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:sq\.?\s*fts?\.?|sqfts?|square\s*feets?|ft²|ft2)(?![A-Za-z0-9])/gi,
  },
  {
    kind: 'price_per_area',
    unit: 'sq_ft',
    sourceHint: 'AUD',
    regex:
      /(?:AUD\s*|A\$\s*|AU\$\s*)(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:sq\.?\s*fts?\.?|sqfts?|square\s*feets?|ft²|ft2)(?![A-Za-z0-9])/gi,
  },
  {
    kind: 'price_per_area',
    unit: 'sq_ft',
    sourceHint: 'GBP',
    regex:
      /(?:GBP\s*|£\s*)(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:sq\.?\s*fts?\.?|sqfts?|square\s*feets?|ft²|ft2)(?![A-Za-z0-9])/gi,
  },
  {
    kind: 'price_per_area',
    unit: 'sq_ft',
    sourceHint: 'USD',
    regex:
      /(?:(?:USD|US\$)\s*|\$\s*)(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:sq\.?\s*fts?\.?|sqfts?|square\s*feets?|ft²|ft2)(?![A-Za-z0-9])/gi,
  },
  {
    kind: 'price_per_volume',
    unit: 'pint',
    sourceHint: 'USD',
    regex:
      /(?:(?:USD|US\$|GBP)\s*|[£$]\s*)(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:pints?|pts?\.?)\b/gi,
  },
  {
    kind: 'price_per_volume',
    unit: 'quart',
    sourceHint: 'USD',
    regex:
      /(?:(?:USD|US\$|GBP)\s*|[£$]\s*)(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:quarts?|qts?\.?)\b/gi,
  },
  {
    kind: 'price_per_volume',
    unit: 'fl_oz',
    sourceHint: 'USD',
    regex:
      /(?:(?:USD|US\$|GBP)\s*|[£$]\s*)(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:fl\.?\s*ozs?\.?|fluid\s*ounces?|flozs?)\b/gi,
  },
  // Metric unit prices — full currency prefixes; sourceHint null → resolve from raw (R9 #3)
  {
    kind: 'price_per_metric',
    unit: 'L',
    sourceHint: null,
    regex:
      /(?:(?:CAD|CA\$|C\$|USD|US\$|GBP|AUD|A\$|MXN|HK\$|NT\$|S\$|R\$|J\$|CHF|EUR|CNY|JPY|INR)\s*|[£$€¥￥₹]\s*)(\d{1,3}(?:\.\d{3})+,\d+|\d+(?:[.,]\d+)?)\s*(?:\/|\bper\b)\s*(?:L|l|litres?|liters?)\b/gi,
  },
  {
    kind: 'price_per_metric',
    unit: 'kg',
    sourceHint: null,
    regex:
      /(?:(?:CAD|CA\$|C\$|USD|US\$|GBP|AUD|A\$|MXN|HK\$|NT\$|S\$|R\$|J\$|CHF|EUR|CNY|JPY|BRL|INR|PLN)\s*|[£$€¥￥₹]\s*)(\d{1,3}(?:\.\d{3})+,\d+|\d+(?:[.,]\d+)?)\s*(?:\/|\bper\b)\s*kg\b/gi,
  },
  {
    kind: 'price_per_metric',
    unit: '100g',
    sourceHint: null,
    regex:
      /(?:(?:CAD|CA\$|C\$|USD|US\$|GBP|EUR|CHF)\s*|[£$€]\s*)(\d{1,3}(?:\.\d{3})+,\d+|\d+(?:[.,]\d+)?)\s*(?:\/|\bper\b)\s*100\s*g\b/gi,
  },
  // Suffix unit prices: 5,99 €/kg · 19,90 zł/kg · 3.99 $/kg · ¥500/kg
  {
    kind: 'price_per_metric',
    unit: 'kg',
    sourceHint: 'EUR',
    regex:
      /(\d{1,3}(?:\.\d{3})+,\d+|\d+(?:[.,]\d+)?)\s*(?:€|EUR)\s*(?:\/|\bper\b)\s*kg\b/gi,
  },
  {
    kind: 'price_per_metric',
    unit: 'L',
    sourceHint: 'EUR',
    regex:
      /(\d{1,3}(?:\.\d{3})+,\d+|\d+(?:[.,]\d+)?)\s*(?:€|EUR)\s*(?:\/|\bper\b)\s*(?:L|l|litres?|liters?)\b/gi,
  },
  {
    kind: 'price_per_metric',
    unit: 'kg',
    sourceHint: 'PLN',
    regex:
      /(\d{1,3}(?:\.\d{3})+,\d+|\d+(?:[.,]\d+)?)\s*zł\s*(?:\/|\bper\b)\s*kg\b/gi,
  },
  {
    kind: 'price_per_metric',
    unit: 'kg',
    sourceHint: 'USD',
    regex:
      /(\d+(?:[.,]\d+)?)\s*\$\s*(?:\/|\bper\b)\s*kg\b/gi,
  },
  {
    kind: 'price_per_metric',
    unit: 'kg',
    sourceHint: 'JPY',
    regex:
      /(?:¥|￥)\s*(\d+(?:[.,]\d+)?)\s*(?:\/|\bper\b)\s*kg\b/gi,
  },
  {
    kind: 'price_per_metric',
    unit: 'kg',
    sourceHint: 'INR',
    regex:
      /(?:₹)\s*(\d+(?:[.,]\d+)?)\s*(?:\/|\bper\b)\s*kg\b/gi,
  },
  {
    kind: 'price_per_metric',
    unit: 'kg',
    sourceHint: 'CHF',
    regex:
      /(?:CHF)\s*(\d+(?:[.,]\d+)?)\s*(?:\/|\bper\b)\s*kg\b/gi,
  },
  // UK pence per litre → GBP/L (145.9p/litre and 145.9 p/litre)
  {
    kind: 'price_per_metric',
    unit: 'L',
    sourceHint: 'GBP',
    scale: 0.01,
    regex:
      /(\d+(?:[.,]\d+)?)(?:\s*)(?:p|pence)(?:\s*)(?:\/|\bper\b)(?:\s*)(?:L|l|litres?|liters?)\b/gi,
  },
  // UK pence per kg: 99p/kg · 45p/kg
  {
    kind: 'price_per_metric',
    unit: 'kg',
    sourceHint: 'GBP',
    scale: 0.01,
    regex: /(\d+(?:[.,]\d+)?)(?:\s*)(?:p|pence)(?:\s*)(?:\/|\bper\b)(?:\s*)kg\b/gi,
  },
  // UK pence per 100g: 99p/100g — keep /100g suffix in label path
  {
    kind: 'price_per_metric',
    unit: '100g',
    sourceHint: 'GBP',
    scale: 0.01,
    regex: /(\d+(?:[.,]\d+)?)(?:\s*)(?:p|pence)(?:\s*)(?:\/|\bper\b)(?:\s*)100\s*g\b/gi,
  },
  // Bare UK pence: 99p / 10p / 5p each / 145.9p — not 1080p/720p / not "p. 5"
  {
    kind: 'currency',
    unit: 'GBP',
    sourceHint: 'GBP',
    scale: 0.01,
    regex:
      /(?<![A-Za-z0-9])(?!(?:480|720|1080|1440|2160)p(?:\s|$))(\d+(?:[.,]\d+)?)p(?![A-Za-z.])(?:\s*each)?/gi,
  },
  {
    kind: 'currency',
    unit: 'GBP',
    sourceHint: 'GBP',
    scale: 0.01,
    regex: /(?<![A-Za-z])(\d+(?:[.,]\d+)?)\s+pence\b/gi,
  },
  // Bare £ ranges (no /kg): £1.50-£2.50 · £2–£3
  {
    kind: 'currency',
    unit: 'GBP',
    sourceHint: 'GBP',
    rangePair: true,
    regex:
      /(?:(?:GBP)\s*|£\s*)(\d+(?:\.\d+)?)\s*[-–—]\s*(?:(?:GBP)\s*|£\s*)?(\d+(?:\.\d+)?)(?!\s*(?:\/|\bper\b))/gi,
  },
  // US/CA cents per litre → USD/L (or CAD by region)
  {
    kind: 'price_per_metric',
    unit: 'L',
    sourceHint: 'USD',
    scale: 0.01,
    regex:
      /(\d+(?:[.,]\d+)?)\s*(?:¢|cents?)\s*(?:\/|\bper\b)\s*(?:L|l|litres?|liters?)\b/gi,
  },
  // HUF unit price before bare Ft currency (R11 keeps /kg)
  {
    kind: 'price_per_metric',
    unit: 'kg',
    sourceHint: 'HUF',
    regex: /(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+(?:[.,]\d+)?)\s*Ft\s*(?:\/|\bper\b)\s*kg\b/g,
  },
  // ISO HUF/kg: 990 HUF/kg
  {
    kind: 'price_per_metric',
    unit: 'kg',
    sourceHint: 'HUF',
    regex: /(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+(?:[.,]\d+)?)\s*HUF\s*(?:\/|\bper\b)\s*kg\b/gi,
  },
  // ISO / € / ¥ imperial unit prices (AUD 3.99/oz, EUR 3.99/lb, …).
  // After USD/CAD/GBP/AUD-specific rules so US/CA/UK matches stay first; before
  // bare ISO currency so "AUD 3.99/oz" is a unit price, not a plain amount.
  ...isoImperialUnitPriceRules(),
  ...buildCurrencyDetectionRules(),
  // Explicit °C / °F BEFORE bare oven temps (R9 #1). Ranges first via NUMBER_CAPTURE.
  // Also `Oven 220C` / `180C` without degree mark (word-boundary so Cups/Calorie safe).
  {
    kind: 'unit',
    unit: 'celsius',
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*(?:°\\s*[Cc]|degrees?\\s*(?:C|Celsius)|Celsius)\\b`, 'gi'),
  },
  {
    kind: 'unit',
    unit: 'celsius',
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*C\\b`, 'g'),
  },
  {
    kind: 'unit',
    unit: 'fahrenheit',
    regex: new RegExp(
      `${NUMBER_CAPTURE}\\s*(?:°\\s*[Ff]|℉|degrees?\\s*(?:F|Fahrenheit)|Fahrenheit)\\b`,
      'gi',
    ),
  },
  {
    kind: 'unit',
    unit: 'fahrenheit',
    // Unicode DEGREE FAHRENHEIT (U+2109) glued or spaced: 72℉
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*\\u2109`, 'g'),
  },
  {
    kind: 'unit',
    unit: 'fahrenheit',
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*°?\\s*F\\b`, 'g'),
  },
  // Metric litres — L/l is volume, never LSL currency (R11)
  {
    kind: 'unit',
    unit: 'litre',
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*(?:L|l|litres?|liters?)\\b`, 'g'),
  },
  {
    kind: 'unit',
    unit: 'mph',
    // Ranges first via NUMBER_CAPTURE so 0-60 mph is not "-60 mph"
    regex: new RegExp(
      `${NUMBER_CAPTURE}\\s*(?:mph|mi\\/h|miles?\\s*per\\s*hours?)\\b`,
      'gi',
    ),
  },
  // Already metric speeds — identity path (R16: do not re-convert)
  {
    kind: 'unit',
    unit: 'km_h',
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*(?:km\\/h|kmh|kph)\\b`, 'gi'),
  },
  // Metric tonne BEFORE loose Max/Limit speed shapes (R14: Max 7.5T)
  {
    kind: 'unit',
    unit: 'tonne',
    regex: /(-?\d+(?:\.\d+)?)\s*[Tt](?![A-Za-z])\b/g,
  },
  {
    kind: 'unit',
    unit: 'tonne',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:tonnes?|metric\s*tons?)\b/gi,
  },
  // Metric mass BEFORE Max/Limit speed (R17: Limit/Max + g/kg 必换)
  {
    kind: 'unit',
    unit: 'kg',
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*(?:kg|kilograms?|kilos?)\\b`, 'gi'),
  },
  {
    kind: 'unit',
    unit: 'g',
    // Plain g / gram(s); avoid matching "g" inside "kg" via negative lookbehind
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*(?:grams?|(?<![kK])g)\\b`, 'gi'),
  },
  // Speed-limit OCR shapes — table conversion only for posted-limit phrasing (R15)
  {
    kind: 'unit',
    unit: 'speed_limit',
    regex: /\bSpeed\s*limits?\s*:?\s*(-?\d+(?:\.\d+)?)(?!\s*(?:[Tt]\b|kg\b|g\b|lb\b|oz\b|ton))/gi,
  },
  {
    kind: 'unit',
    unit: 'speed_limit',
    regex:
      /\b(?:posted\s+)?speed\s*limits?\s*:?\s*(-?\d+(?:\.\d+)?)\s*(?:mph)?(?!\s*(?:[Tt]\b|kg\b|g\b|lb\b|oz\b|ton))\b/gi,
  },
  {
    kind: 'unit',
    unit: 'speed_limit',
    regex: /\b(-?\d+(?:\.\d+)?)\s*mph\s*(?:speed\s*)?limits?\b/gi,
  },
  {
    kind: 'unit',
    unit: 'speed_limit',
    regex: /\b(-?\d+(?:\.\d+)?)\s*mph\s*zones?\b/gi,
  },
  // Vehicle / car top speed FIRST — precise mph (R16: not the posted-limit table)
  {
    kind: 'unit',
    unit: 'mph',
    regex:
      /\b(?:Cars?|Vehicles?|Auto(?:motive)?)\s+Max(?:imum)?(?:\s+speeds?)?\s*:?\s*(-?\d+(?:\.\d+)?)\s*(?:mph|mi\/h)?\b/gi,
  },
  // All-caps road-sign MAX SPEED / MAXIMUM SPEED → limit table (R16); case-sensitive (R17)
  {
    kind: 'unit',
    unit: 'speed_limit',
    regex:
      /\b(?<!(?:Car|Cars|Vehicle|Vehicles|Automotive)\s)MAX(?:IMUM)?\s+SPEEDS?\s*:?\s*(-?\d+(?:\.\d+)?)\b/g,
  },
  // Title/mixed "Max speed" / "Maximum speed" → precise mph (R17; not the plate table)
  {
    kind: 'unit',
    unit: 'mph',
    regex:
      /\b(?<!(?:Car|Cars|Vehicle|Vehicles|Automotive)\s)Max(?:imum)?\s+speeds?\s*:?\s*(-?\d+(?:\.\d+)?)\s*(?:mph|mi\/h)?\b/gi,
  },
  {
    kind: 'unit',
    unit: 'speed_limit',
    regex: /\b(?<!(?:Car|Cars|Vehicle|Vehicles|Automotive)\s)Max(?:imum)?\s+(-?\d+(?:\.\d+)?)\s*mph\b/gi,
  },
  {
    kind: 'unit',
    unit: 'speed_limit',
    // R17: LIMIT / Limit / Posted (any case) + mph
    regex: /\b(?:Limit|Posted)\s+(-?\d+(?:\.\d+)?)\s*mph\b/gi,
  },
  // Bare Max/Limit/MAXIMUM/LIMIT N → table (R15–R18); skip mass/volume/imperial OR purchase caps
  // (per/each/items/pack/customer/household) — those are not posted speed limits.
  // R17: case-insensitive LIMIT. R18: also skip gal/cups/psi/fl oz/qt/pint/…
  {
    kind: 'unit',
    unit: 'speed_limit',
    regex:
      /\b(?<!(?:Car|Cars|Vehicle|Vehicles|Automotive)\s)(?:max(?:imum)?|limit|posted)\s*:?\s*(-?\d+(?:\.\d+)?)(?!\d)(?!\s*[A-Za-z]{2,})(?!\s*(?:[Tt]\b|kg\b|g\b|lbs?\b|oz\b|fl\.?\s*oz|tons?|tonnes?|ml\b|L\b|mph\b|speeds?\b|gals?|gallons?|cups?|tbsps?|tablespoons?|tsps?|teaspoons?|psis?|qts?|quarts?|pints?|pts?\b|fts?|feet|foot|ins?\b|inches|yards?|yds?|mi\b|miles?|acres?|stone|st\b|hp\b|mpg\b|kn\b|knots?|bags?|boxes?|bottles?|cans?|per\b|each\b|items?\b|packs?\b|customers?\b|households?\b))/gi,
  },
  {
    kind: 'unit',
    unit: 'mph',
    regex:
      /\b(?:Winds?|Gusts?|Walk|Hurricane|Storm|Gale|Breezes?)\s*:?\s*(-?\d+(?:\.\d+)?)\s*(?:mph|mi\/h)?\b/gi,
  },
  // R17: 红圈仅真实版式 — no free-text "red circle"/"square" OCR cues.
  // Real UK/US signs arrive as LIMIT / Speed limit / N mph / MAX SPEED via OCR.
  {
    kind: 'unit',
    unit: 'mpg',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:mpg|mi\/gal|miles?\s*per\s*gallons?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'kn',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:knots?|kn\.?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'psi',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:psi|lb\/in²|pounds?\s*per\s*square\s*inch(?:es)?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'hp',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:hp|bhp|horsepower)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'sq_ft',
    regex: new RegExp(
      `${NUMBER_CAPTURE}\\s*(?:sq\\.?\\s*fts?\\.?|sqfts?|square\\s*feets?|ft²|ft2)(?![A-Za-z0-9])`,
      'gi',
    ),
  },
  {
    kind: 'unit',
    unit: 'acre',
    regex: /(-?\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:acres?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'stone',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:stones?|st\.?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'gas_mark',
    // Oven Gas / Gas mark — never match mid-decimal or fuel "Gas 3.49/gal"
    regex:
      /\bGas(?:\s*mark)?\s*(\d+(?:[./]\d+)?|[\u00bc\u00bd\u00be]|1\s*\/\s*2|1\s*\/\s*4)(?![.\dA-Za-z0-9])(?!\s*(?:\/|\bper\b)\s*(?:gals?\.?|gallons?))/gi,
  },
  {
    kind: 'unit',
    unit: 'long_ton',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:long\s*tons?|UK\s*tons?|imperial\s*tons?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'short_ton',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:short\s*tons?|US\s*tons?|tons?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'fl_oz',
    regex:
      /(-?\d+(?:\.\d+)?(?:\s+\d+\/\d+)?|\d+\/\d+|[\u00bc-\u00be\u2150-\u215e])\s*(?:fl\.?\s*ozs?\.?|fluid\s*ounces?|flozs?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'gal',
    regex:
      /(-?\d+(?:,\d{3})*(?:\.\d+)?(?:\s+\d+\/\d+)?|\d+\/\d+|\d+(?:\.\d+)?\s*[-–—]\s*\d+(?:\.\d+)?|[\u00bc-\u00be])\s*(?:gallons?|gals?\.?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'quart',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:quarts?|qts?\.?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'pint',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:pints?|pts?\.?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'pint',
    regex: /\b(?:Pint\s+of\s+\w+|Draught\s+pint|Draft\s+pint)\b/gi,
    impliedValue: 1,
  },
  {
    kind: 'unit',
    unit: 'cup',
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*(?:cups?)\\b`, 'gi'),
  },
  {
    kind: 'unit',
    unit: 'tbsp',
    regex: new RegExp(
      `${NUMBER_CAPTURE}\\s*(?:tbsps?\\.?|tablespoons?)\\b`,
      'gi',
    ),
  },
  {
    kind: 'unit',
    unit: 'tsp',
    regex: new RegExp(
      `${NUMBER_CAPTURE}\\s*(?:tsps?\\.?|teaspoons?)\\b`,
      'gi',
    ),
  },
  {
    kind: 'unit',
    unit: 'lb',
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*(?:lbs?\\.?|pounds?)\\b`, 'gi'),
  },
  // Metric millilitres (distinct from mi)
  {
    kind: 'unit',
    unit: 'ml',
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*(?:mL|ml|millilitres?|milliliters?)\\b`, 'g'),
  },
  // Metric metres: ¼ m / 0.5 m
  {
    kind: 'unit',
    unit: 'm',
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*(?:metres?|meters?|(?<![A-Za-z])m)\\b`, 'gi'),
  },
  {
    kind: 'unit',
    unit: 'oz',
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*(?:ozs?\\.?|ounces?)\\b`, 'gi'),
  },
  {
    kind: 'unit',
    unit: 'mi',
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*(?:miles?|mi\\.?)\\b`, 'gi'),
  },
  // UK/US place + bare miles (R13 #5): "London 45" → miles; CA skips in analyzeText
  {
    kind: 'unit',
    unit: 'mi',
    placeDistance: true,
    regex:
      /\b(?:London|Manchester|Birmingham|Edinburgh|Glasgow|Liverpool|Leeds|Bristol|Cardiff|Belfast|Dublin|Cambridge|Oxford|Newcastle|Nottingham|Sheffield|Brighton|Reading|York|New\s+York|Boston|Chicago|Los\s+Angeles|San\s+Francisco|Washington|Philadelphia|Houston|Dallas|Atlanta|Seattle|Denver|Miami|Phoenix|Detroit|Minneapolis)\s+(\d+(?:\.\d+)?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'yd',
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*(?:yards?|yds?\\.?)\\b`, 'gi'),
  },
  {
    kind: 'unit',
    unit: 'ft',
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*(?:feet|foot|ft\\.?)\\b`, 'gi'),
  },
  // R20: lumber / board `2 × 4 in` → one dim-pair hit (before bare inches)
  {
    kind: 'unit',
    unit: 'lumber_in',
    multi: true,
    lumber: true,
    regex:
      /\b(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)\s*(?:inches|inch|ins?\.?|["\u201D\u2033])\b/gi,
  },
  // Bare dimensional lumber stamp `2x4` / `2 × 4` (CA pack lumber class promotes here)
  {
    kind: 'unit',
    unit: 'lumber_in',
    multi: true,
    lumber: true,
    regex: /\b([23468])\s*[×xX]\s*([2468]|10|12)\b(?!\s*(?:mph|miles?|km))/gi,
  },
  {
    kind: 'unit',
    unit: 'in',
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*(?:inches|inch|ins?\\.?)\\b`, 'gi'),
  },
  // Oven / bake / roast — allow "25 min at 400°"; never steal explicit °C/°F
  {
    kind: 'unit',
    unit: 'oven_temp_bare',
    regex: new RegExp(
      `(?:(?:Fan\\s+)?Oven|Bake|Roast|Preheat(?:\\s+(?:the\\s+)?oven)?)(?:\\s+\\d+(?:\\.\\d+)?\\s*(?:min|mins|minutes|hrs?|hours?))*\\s*(?:at|to)?\\s*${NUMBER_CAPTURE}(?!\\s*°?\\s*[CcFf]\\b)(?:\\s*°)?(?!\\s*[CcFf]\\b)\\b`,
      'gi',
    ),
  },
  // Thermostat / fever / weather bare ° (region + heuristics)
  {
    kind: 'unit',
    unit: 'temp_bare',
    regex: new RegExp(
      `(?:Thermostat|Fever|Body\\s*temp|High|Low|Today|Temp(?:erature)?|Feels\\s*like)\\s*${NUMBER_CAPTURE}(?!\\s*°?\\s*[CcFf]\\b)(?:\\s*°)?(?!\\s*[CcFf]\\b)\\b`,
      'gi',
    ),
  },
  {
    kind: 'unit',
    unit: 'temp_bare',
    regex: new RegExp(`${NUMBER_CAPTURE}\\s*°(?!\\s*[CcFf]\\b)`, 'g'),
  },
  // Gas without $: bare N.NN/gal
  {
    kind: 'price_per_volume',
    unit: 'gal',
    sourceHint: 'USD',
    regex:
      /(?<![£€¥$\w])(\d{1,3}(?:\.\d{3})+,\d+|\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:gals?\.?|gallons?)\b/gi,
  },
  // Apparel / shoe
  {
    kind: 'apparel',
    unit: 'us_shoe_m',
    regex: /\b(?:US|USA)\s*(?:Men(?:['’]?s)?|M)\s*(?:Size\s*)?(\d+(?:\.\d+)?)\b/gi,
  },
  {
    kind: 'apparel',
    unit: 'us_shoe_w',
    regex:
      /\b(?:US|USA)\s*(?:Women(?:['’]?s)?|W)\s*(?:Size\s*)?(\d+(?:\.\d+)?)\b/gi,
  },
  {
    kind: 'apparel',
    unit: 'uk_shoe',
    regex: /\bUK\s*(?:Size\s*)?(\d+(?:\.\d+)?)\b/gi,
  },
  {
    kind: 'apparel',
    unit: 'us_shoe',
    regex: /\b(?:US|USA)\s*(?:Size\s*)?(\d+(?:\.\d+)?)\b/gi,
  },
  {
    kind: 'apparel',
    unit: 'us_dress',
    regex: /\bSize\s*(\d+)\b/gi,
  },
]

const VOLUME_CONTEXT =
  /\b(?:fl\.?|fluid|vol(?:ume)?|liquid|beverage|drink|pour|ml|mL|liter|litre|net\s*vol|beer|ale|lager|stout|coffee|soda|cola|juice|water|bottle|can|draught|draft|pint)\b/i
const WEIGHT_CONTEXT =
  /\b(?:net\s*wt|weight|wt\.?|solid|meat|produce|nutrition|serving|baking)\b/i

/** Industry locks which detection kinds/units are kept (not only oz/fl oz). */
export const INDUSTRY_POOLS = {
  auto: null,
  baking: new Set([
    'oz', 'fl_oz', 'lb', 'cup', 'tbsp', 'tsp', 'pint', 'quart', 'gal', 'litre', 'fahrenheit', 'celsius', 'temp_bare', 'oven_temp_bare', 'gas_mark',
    'stone', 'price_per_weight', 'price_per_volume', 'price_per_metric', 'currency',
  ]),
  grocery: new Set([
    'oz', 'fl_oz', 'lb', 'gal', 'litre', 'pint', 'quart', 'stone', 'short_ton', 'long_ton', 'tonne',
    'price_per_weight', 'price_per_volume', 'price_per_metric', 'currency',
  ]),
  beverage: new Set([
    'fl_oz', 'gal', 'litre', 'oz', 'pint', 'quart', 'cup',
    'price_per_volume', 'price_per_metric', 'currency',
  ]),
  apparel: new Set([
    'us_shoe', 'us_shoe_m', 'us_shoe_w', 'uk_shoe', 'us_dress', 'apparel',
  ]),
  auto_repair: new Set([
    'oz', 'ft', 'in', 'yd', 'mi', 'mph', 'mpg', 'fahrenheit', 'height_in',
    'psi', 'hp', 'kn', 'sq_ft', 'acre', 'speed_limit',
  ]),
  // Scene: weather OCR often lacks °F — bare degree / High|Low temps
  weather: new Set([
    'fahrenheit', 'celsius', 'temp_bare', 'oven_temp_bare', 'mph', 'mi', 'kn', 'in', 'speed_limit',
  ]),
  // Scene: gas pump OCR often lacks $ — bare N.NN/gal
  gas: new Set([
    'gal', 'mpg', 'price_per_volume', 'price_per_metric', 'currency', 'fl_oz',
  ]),
}

/** Alias scene presets → industry pools (region+scene). */
export const SCENE_PRESETS = {
  weather: 'weather',
  gas: 'gas',
  fuel: 'gas',
}

/** Industry unit-filtering removed — always keep every hit. */
export function hitAllowedByIndustry(_hit, _industryMode) {
  return true
}

export function resolveOzUnit(rawUnit, textContext, industryMode, occasion = null) {
  if (rawUnit === 'fl_oz') return 'fl_oz'
  if (rawUnit !== 'oz') return rawUnit
  const mode = industryMode || 'auto'
  const ctx = textContext || ''
  if (
    mode === 'beverage' ||
    mode === 'liquid' ||
    mode === 'cosmetic' ||
    occasion === 'bar_beer' ||
    occasion === 'bar_spirits' ||
    occasion === 'grocery_beverage'
  ) {
    return 'fl_oz'
  }
  if (
    mode === 'baking' ||
    mode === 'food' ||
    mode === 'grocery' ||
    mode === 'nutrition' ||
    mode === 'tools' ||
    mode === 'auto_repair' ||
    occasion === 'grocery_meat_produce' ||
    occasion === 'grocery_bulk'
  ) {
    return 'oz'
  }
  if (VOLUME_CONTEXT.test(ctx) && !WEIGHT_CONTEXT.test(ctx)) return 'fl_oz'
  return 'oz'
}

function overlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd
}

/** Merge adjacent ft + in hits into one height (also covered by height_ft_in rule). */
export function combineHeightHits(hits) {
  const sorted = [...hits].sort((a, b) => a.start - b.start)
  const out = []
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i]
    const b = sorted[i + 1]
    if (
      a &&
      b &&
      a.kind === 'unit' &&
      b.kind === 'unit' &&
      a.unit === 'ft' &&
      b.unit === 'in' &&
      b.start - a.end <= 3
    ) {
      const totalIn = a.value * 12 + b.value
      out.push({
        start: a.start,
        end: b.end,
        raw: `${a.raw} ${b.raw}`.replace(/\s+/g, ' ').trim(),
        value: totalIn,
        unit: 'height_in',
        kind: 'unit',
        feet: a.value,
        inches: b.value,
      })
      i++
      continue
    }
    out.push(a)
  }
  return out
}

/** Merge `12 st 4 lb` into one stone-based weight. */
export function combineStoneHits(hits) {
  const sorted = [...hits].sort((a, b) => a.start - b.start)
  const out = []
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i]
    const b = sorted[i + 1]
    if (
      a &&
      b &&
      a.kind === 'unit' &&
      b.kind === 'unit' &&
      a.unit === 'stone' &&
      b.unit === 'lb' &&
      b.start - a.end <= 4
    ) {
      const stones = a.value + b.value / 14
      out.push({
        start: a.start,
        end: b.end,
        raw: `${a.raw} ${b.raw}`.replace(/\s+/g, ' ').trim(),
        value: stones,
        unit: 'stone',
        kind: 'unit',
        stones: a.value,
        pounds: b.value,
      })
      i++
      continue
    }
    out.push(a)
  }
  return out
}

/** Merge `7 lb 8 oz` into one pound-based weight. */
export function combineLbOzHits(hits) {
  const sorted = [...hits].sort((a, b) => a.start - b.start)
  const out = []
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i]
    const b = sorted[i + 1]
    if (
      a &&
      b &&
      a.kind === 'unit' &&
      b.kind === 'unit' &&
      a.unit === 'lb' &&
      b.unit === 'oz' &&
      b.start - a.end <= 4
    ) {
      const pounds = a.value + b.value / 16
      out.push({
        start: a.start,
        end: b.end,
        raw: `${a.raw} ${b.raw}`.replace(/\s+/g, ' ').trim(),
        value: pounds,
        unit: 'lb',
        kind: 'unit',
        pounds: a.value,
        ounces: b.value,
      })
      i++
      continue
    }
    out.push(a)
  }
  return out
}

export function detectUnits(text, options = {}) {
  if (!text || !String(text).trim()) return []
  text = normalizeOcrText(text)
  const hits = []
  // Empty locale → OCR price-tag thousands dots; English/US/UK/CA passed explicitly stay decimal
  const numberLocale = options.numberLocale || options.lang || options.srcConfig || ''
  for (const rule of DETECTION_RULES) {
    const re = new RegExp(rule.regex.source, rule.regex.flags)
    let match
    while ((match = re.exec(text)) !== null) {
      const start = match.index
      const end = start + match[0].length
      // R16: posted-sign digits beat bare inches (OCR often adds " junk on red circles)
      const overlapping = hits.filter((h) => overlap(h.start, h.end, start, end))
      if (overlapping.length) {
        if (
          rule.unit === 'speed_limit' &&
          overlapping.every((h) => h.unit === 'in' || h.unit === 'height_in')
        ) {
          for (const h of overlapping) {
            const idx = hits.indexOf(h)
            if (idx >= 0) hits.splice(idx, 1)
          }
        } else {
          continue
        }
      }

      if (rule.lumber || rule.unit === 'lumber_in') {
        const a = parseNumber(match[1], { numberLocale })
        const b = parseNumber(match[2], { numberLocale })
        if (a == null || b == null) continue
        hits.push({
          start,
          end,
          raw: match[0].trim(),
          value: a,
          valueB: b,
          unit: 'lumber_in',
          kind: 'unit',
          dimA: a,
          dimB: b,
        })
        continue
      }
      if (rule.unit === 'height_ft_in' || rule.multi) {
        const feet = parseNumber(match[1])
        const inches = parseNumber(match[2])
        if (feet === null || inches === null) continue
        hits.push({
          start,
          end,
          raw: match[0].trim(),
          value: feet * 12 + inches,
          unit: 'height_in',
          kind: 'unit',
          feet,
          inches,
        })
        continue
      }

      if (rule.rangePair) {
        const a = parseNumber(match[1])
        const b = parseNumber(match[2])
        if (a == null || b == null) continue
        const lo = Math.min(a, b)
        const hi = Math.max(a, b)
        hits.push({
          start,
          end,
          raw: match[0].trim(),
          value: (lo + hi) / 2,
          valueMin: lo,
          valueMax: hi,
          isRange: true,
          unit: rule.unit,
          kind: rule.kind,
          sourceHint: rule.sourceHint || null,
          placeDistance: !!rule.placeDistance,
        })
        continue
      }

      let qty
      if (rule.impliedValue != null && (match[1] == null || match[1] === '')) {
        qty = { value: rule.impliedValue, min: rule.impliedValue, max: rule.impliedValue, isRange: false }
      } else if (rule.unit === 'gas_mark') {
        const rawMark = String(match[1] || '').trim()
        let mark = null
        if (/^[\u00bc]$/.test(rawMark) || /^1\s*\/\s*4$/.test(rawMark)) mark = 0.25
        else if (/^[\u00bd]$/.test(rawMark) || /^1\s*\/\s*2$/.test(rawMark)) mark = 0.5
        else if (/^[\u00be]$/.test(rawMark) || /^3\s*\/\s*4$/.test(rawMark)) mark = 0.75
        else mark = parseNumber(rawMark.replace('/', '.'))
        if (mark == null || !Number.isFinite(mark)) continue
        qty = { value: mark, min: mark, max: mark, isRange: false }
      } else {
        qty = parseQuantity(match[1], {
          numberLocale: rule.numberLocale || numberLocale,
          dotThousands: rule.dotThousands,
        })
      }
      if (!qty) continue
      const scale = rule.scale != null ? Number(rule.scale) : 1
      const value = qty.value * scale
      hits.push({
        start,
        end,
        raw: match[0].trim(),
        value,
        valueMin: qty.min * scale,
        valueMax: qty.max * scale,
        isRange: qty.isRange,
        unit: rule.unit,
        kind: rule.kind,
        sourceHint: rule.sourceHint || null,
        placeDistance: !!rule.placeDistance,
      })
    }
  }
  hits.sort((a, b) => a.start - b.start)
  return combineLbOzHits(combineStoneHits(combineHeightHits(hits)))
}

export function utcDateKey(d = new Date()) {
  return d.toISOString().slice(0, 10)
}

export function readFxCache() {
  try {
    const raw = localStorage.getItem(FX_CACHE_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function writeFxCache(payload) {
  const entry = {
    dateKey: payload.dateKey || utcDateKey(),
    dataDate: payload.dataDate || payload.dateKey || utcDateKey(),
    fetchedAt: Date.now(),
    base: payload.base_code || payload.base || 'USD',
    rates: payload.rates || {},
    sourceUrl: payload.sourceUrl || null,
    sourceName: payload.sourceName || fxSourceName(payload.sourceUrl),
  }
  localStorage.setItem(FX_CACHE_KEY, JSON.stringify(entry))
  return entry
}

export function fxSourceName(url) {
  const u = String(url || '')
  if (/open\.er-api/.test(u)) return 'open.er-api.com'
  if (/frankfurter\.dev/.test(u)) return 'frankfurter.dev'
  if (/frankfurter\.app/.test(u)) return 'frankfurter.app'
  if (!u) return 'cache'
  try {
    return new URL(u).hostname
  } catch {
    return 'fx'
  }
}

/** True when target currency exists in the USD rate table. */
export function fxRateAvailable(targetCurrency, cache = null) {
  if (!targetCurrency || targetCurrency === 'OFF') return true
  if (targetCurrency === 'USD') return true
  const entry = cache || (typeof localStorage !== 'undefined' ? readFxCache() : null)
  if (!entry?.rates) return false
  return Number.isFinite(entry.rates[targetCurrency])
}

export function getCachedRate(targetCurrency, cache = null) {
  const entry = cache || (typeof localStorage !== 'undefined' ? readFxCache() : null)
  if (!entry || !entry.rates) return null
  if (targetCurrency === 'USD' || targetCurrency === entry.base) return 1
  const rate = entry.rates[targetCurrency]
  return Number.isFinite(rate) ? rate : null
}

/** Source→target using USD-based open.er-api table. */
export function getCrossRate(sourceCurrencyCode, targetCurrency, cache = null) {
  const src = sourceCurrencyCode || 'USD'
  const tgt = targetCurrency
  if (!tgt || tgt === 'OFF') return null
  if (src === tgt) return 1
  const entry = cache || (typeof localStorage !== 'undefined' ? readFxCache() : null)
  if (!entry?.rates) return null
  if (src === 'USD' || src === entry.base) return getCachedRate(tgt, entry)
  if (tgt === 'USD' || tgt === entry.base) {
    const s = getCachedRate(src, entry)
    return s != null && s !== 0 ? 1 / s : null
  }
  const s = getCachedRate(src, entry)
  const t = getCachedRate(tgt, entry)
  if (s == null || t == null || s === 0) return null
  return t / s
}

function normalizeFxPayload(data, sourceUrl) {
  // open.er-api.com: { base_code, rates, time_last_update_utc? }
  // frankfurter.dev: { base, rates, date }
  const rates = data?.rates
  if (!rates || typeof rates !== 'object') return null
  const base = data.base_code || data.base || 'USD'
  let usdRates = { ...rates, [base]: rates[base] ?? 1 }
  if (base !== 'USD') {
    const basePerUsd = rates.USD
    if (basePerUsd == null || !basePerUsd) return null
    usdRates = { USD: 1 }
    for (const [code, v] of Object.entries(rates)) {
      if (code === 'USD') continue
      usdRates[code] = v / basePerUsd
    }
  }
  let dataDate = utcDateKey()
  if (typeof data.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(data.date)) {
    dataDate = data.date.slice(0, 10)
  } else if (typeof data.time_last_update_utc === 'string') {
    const parsed = Date.parse(data.time_last_update_utc)
    if (Number.isFinite(parsed)) dataDate = utcDateKey(new Date(parsed))
  }
  return {
    dateKey: dataDate,
    dataDate,
    fetchedAt: Date.now(),
    base: 'USD',
    rates: usdRates,
    sourceUrl,
    sourceName: fxSourceName(sourceUrl),
  }
}

/**
 * Fresh when we already successfully fetched today, or dataDate is today,
 * or last success is still within maxAge (weekend frankfurter stale dates).
 * Avoids re-hitting both FX APIs every request when provider dataDate is Friday.
 */
export function fxIsFresh(entry, now = Date.now(), maxAgeMs = FX_STALE_MS) {
  if (!entry?.rates) return false
  const today = utcDateKey(new Date(now))
  if (entry.fetchedAt) {
    const fetchedDay = utcDateKey(new Date(entry.fetchedAt))
    if (fetchedDay === today) return true
    if (now - entry.fetchedAt < maxAgeMs) return true
  }
  const dataDate = entry.dataDate || entry.dateKey
  if (dataDate && dataDate === today) return true
  return false
}

export async function fetchFxRates({ force = false, maxAgeMs = FX_STALE_MS } = {}) {
  const cached = typeof localStorage !== 'undefined' ? readFxCache() : null
  if (!force && cached?.rates && fxIsFresh(cached, Date.now(), maxAgeMs)) {
    return {
      ...cached,
      source: 'cache',
      stale: false,
      sourceName: cached.sourceName || fxSourceName(cached.sourceUrl) || 'cache',
    }
  }

  const urls = [...new Set(FX_API_FALLBACKS)]
  let lastError
  let bestPartial = null
  for (const url of urls) {
    try {
      const res = await fetch(url, { cache: 'no-store' })
      if (!res.ok) throw new Error(`FX HTTP ${res.status}`)
      const data = await res.json()
      const normalized = normalizeFxPayload(data, url)
      if (!normalized) throw new Error('FX payload missing rates')
      // R8 #11: if primary er-api succeeds, use it even when some codes (e.g. KPW) are missing.
      // Only fall back to frankfurter when the request itself fails.
      const missing = FX_REQUIRED_TARGETS.filter((c) => !Number.isFinite(normalized.rates[c]))
      const isPrimary = /open\.er-api/.test(url)
      if (!isPrimary && missing.length) {
        if (
          !bestPartial ||
          missing.length < (bestPartial.missing?.length ?? Infinity)
        ) {
          bestPartial = { ...normalized, missing }
        }
        lastError = new Error(`FX missing ${missing.slice(0, 8).join(',')}`)
        continue
      }
      if (typeof localStorage !== 'undefined') {
        const entry = writeFxCache({
          base_code: 'USD',
          rates: normalized.rates,
          dateKey: normalized.dateKey,
          dataDate: normalized.dataDate,
          sourceUrl: url,
          sourceName: normalized.sourceName,
        })
        return {
          ...entry,
          fetchedAt: normalized.fetchedAt,
          source: 'network',
          stale: false,
          sourceUrl: url,
          sourceName: normalized.sourceName,
          missingTargets: missing,
        }
      }
      return {
        ...normalized,
        source: 'network',
        stale: false,
        missingTargets: missing,
      }
    } catch (err) {
      lastError = err
    }
  }
  // Fall back to partial network result (e.g. frankfurter without TWD) if no better.
  if (bestPartial?.rates) {
    if (typeof localStorage !== 'undefined') {
      const entry = writeFxCache({
        base_code: 'USD',
        rates: bestPartial.rates,
        dateKey: bestPartial.dateKey,
        dataDate: bestPartial.dataDate,
        sourceUrl: bestPartial.sourceUrl,
        sourceName: bestPartial.sourceName,
      })
      return {
        ...entry,
        source: 'network',
        stale: false,
        missingTargets: bestPartial.missing,
        sourceUrl: bestPartial.sourceUrl,
        sourceName: bestPartial.sourceName,
      }
    }
    return {
      ...bestPartial,
      source: 'network',
      stale: false,
      missingTargets: bestPartial.missing,
    }
  }
  if (cached?.rates) {
    return {
      ...cached,
      source: 'cache',
      stale: true,
      error: String(lastError),
      sourceName: cached.sourceName || 'cache',
    }
  }
  throw lastError || new Error('FX unavailable')
}

/** $/lb or £/lb → currency per kg: price / 0.45359237 * rate */
export function pricePerKg(pricePerLb, exchangeRate = 1) {
  return (Number(pricePerLb) / LB_KG) * Number(exchangeRate || 1)
}

/** $/oz → currency per kg */
export function pricePerKgFromOz(pricePerOz, exchangeRate = 1) {
  const kgPerOz = OZ_G / 1000
  return (Number(pricePerOz) / kgPerOz) * Number(exchangeRate || 1)
}

export function pricePerLitre(currentPrice, exchangeRate, litreFactor = GAL_L_US) {
  return (Number(currentPrice) / litreFactor) * Number(exchangeRate || 1)
}

/** $/sq ft → currency per m²: price * 10.7639104 * rate */
export function pricePerSqM(pricePerSqFt, exchangeRate = 1) {
  return Number(pricePerSqFt) * SQFT_PER_M2 * Number(exchangeRate || 1)
}

/** Resolve litres-per-unit for price_per_volume. */
export function volumeLitresFactor(unit, srcConfig = 'US') {
  const u = String(unit || '').toLowerCase()
  if (u === 'gal') return gallonLitres(srcConfig)
  if (u === 'pint' || u === 'pt') return pintLitres(srcConfig)
  if (u === 'quart' || u === 'qt') return quartLitres(srcConfig)
  if (u === 'fl_oz' || u === 'floz') return flOzMl(srcConfig) / 1000
  return null
}

/**
 * getConversionResult — $/lb → /kg; $/gal → /L; source→target FX.
 */
export function getConversionResult(rawValue, unitType, currentPrice, options = {}) {
  let targetCurrency = options.targetCurrency
  if (targetCurrency == null && typeof document !== 'undefined') {
    const el = document.getElementById('currencyConfig')
    targetCurrency = el ? el.value : 'OFF'
  }
  if (!targetCurrency) targetCurrency = 'OFF'

  const industryMode = options.industryMode || 'auto'
  const textContext = options.textContext || ''
  let unit = resolveOzUnit(unitType, textContext, industryMode)

  const strings = options.strings || {}
  if (unit === 'us_shoe_m') {
    const shoe = convertUsShoeMen(rawValue)
    return euCnLabel(strings, shoe.eu)
  }
  if (unit === 'us_shoe_w' || unit === 'us_shoe') {
    const shoe = convertUsShoeWomen(rawValue)
    return euCnLabel(strings, shoe.eu)
  }
  if (unit === 'uk_shoe') {
    const shoe = convertUkShoe(rawValue)
    return euCnLabel(strings, shoe.eu)
  }
  if (unit === 'us_dress') {
    const dress = convertUsDress(rawValue)
    return dressLabel(strings, dress.cn, dress.band)
  }

  const srcCfg = options.srcConfig || options.sourceCurrency || 'US'
  const galFactor =
    options.gallonLitres != null ? options.gallonLitres : gallonLitres(srcCfg)

  let unitForConvert = unit === 'height_in' ? 'height_in' : unit
  if (unitForConvert === 'temp_bare') {
    unitForConvert = bareTempUnit(srcCfg) === 'celsius' ? 'celsius' : 'fahrenheit'
  }
  if (unitForConvert === 'ton' || unitForConvert === 'tons' || unitForConvert === 'short_ton') {
    // Bare "tons" follow region: UK → long; CA/US → short (W&M Act / NIST)
    if (String(unitType || '').toLowerCase() === 'short_ton' || unitForConvert === 'short_ton') {
      if (!/long|uk|imperial/i.test(String(options.textContext || ''))) {
        unitForConvert = bareTonUnit(srcCfg)
      }
    }
  }

  const convertOpts = {
    gallonLitres: galFactor,
    srcConfig: srcCfg,
    pintLitres: options.pintLitres,
    quartLitres: options.quartLitres,
    cupLitres:
      options.cupLitres != null
        ? options.cupLitres
        : cupLitres(srcCfg, { text: options.textContext || options.text || '' }),
    mpgFactor: options.mpgFactor != null ? options.mpgFactor : mpgFactor(srcCfg),
    flOzMl: options.flOzMl,
  }

  const numLocale = options.numberLocale || options.lang || ''
  const fmtRoad = (mv) => {
    if (mv.roadSign && Math.abs(mv.value) < 1000) {
      return `${formatNumber(mv.value, 1, { numberLocale: numLocale, keepTrailingZeros: true })} ${mv.unit}`
    }
    return `${formatNumber(mv.value, null, numLocale)} ${mv.unit}`
  }
  const fmtMetric = (mv) =>
    mv.roadSign ? fmtRoad(mv) : `${formatNumber(mv.value, null, numLocale)} ${mv.unit}`

  let resultText
  if (options.isRange && options.valueMin != null && options.valueMax != null) {
    const a = convertUnit(options.valueMin, unitForConvert, convertOpts)
    const b = convertUnit(options.valueMax, unitForConvert, convertOpts)
    const lo = Math.min(a.value, b.value)
    const hi = Math.max(a.value, b.value)
    if (a.roadSign && Math.abs(lo) < 1000 && Math.abs(hi) < 1000) {
      const loc = { numberLocale: numLocale, keepTrailingZeros: true }
      resultText = `${formatNumber(lo, 1, loc)}–${formatNumber(hi, 1, loc)} ${a.unit}`
    } else {
      resultText = `${formatNumber(lo, null, numLocale)}–${formatNumber(hi, null, numLocale)} ${a.unit}`
    }
  } else {
    const metricValue = convertUnit(rawValue, unitForConvert, convertOpts)
    resultText = fmtMetric(metricValue)
  }

  // FX on getConversionResult only for weight/volume priceables — never mph/speed/temp/length.
  const PRICEABLE = new Set(['lb', 'lbs', 'gal', 'gallon', 'gallons', 'oz'])
  const allowPriceFx =
    options.attachPrice === true ||
    (options.attachPrice !== false &&
      currentPrice != null &&
      currentPrice !== '' &&
      (PRICEABLE.has(unit) || PRICEABLE.has(String(unitType || '').toLowerCase())))
  if (allowPriceFx && currentPrice != null && currentPrice !== '') {
    const src = options.sourceCurrency || 'USD'
    if (targetCurrency === 'OFF') {
      if (unit === 'lb' || unitType === 'lb') {
        const ppk = pricePerKg(currentPrice, 1)
        resultText += ` / ${getCurrencySymbol(src)}${ppk.toFixed(2)}/kg`
      }
    } else {
      const exchangeRate =
        options.exchangeRate != null
          ? options.exchangeRate
          : getCrossRate(src, targetCurrency, options.fxCache || null)
      if (exchangeRate != null) {
        if (unit === 'lb' || unitType === 'lb') {
          const ppk = pricePerKg(currentPrice, exchangeRate)
          resultText += ` / ${getCurrencySymbol(targetCurrency)}${ppk.toFixed(2)}/kg`
        } else if (unit === 'gal' || unitType === 'gal') {
          const ppl = pricePerLitre(currentPrice, exchangeRate, galFactor)
          resultText += ` / ${getCurrencySymbol(targetCurrency)}${ppl.toFixed(2)}/${litreLabel(strings)}`
        }
      }
    }
  }

  return resultText
}

/**
 * Explicit $ / £ / USD / GBP in the hit override srcConfig region FX base.
 */
export function fxBaseFromHit(hit, fallbackSource = 'USD', options = {}) {
  // Manual source lock: ignore symbol / locale / timezone inference
  if (
    options.lockSourceCurrency &&
    options.sourceCurrency &&
    options.sourceCurrency !== 'OFF'
  ) {
    return options.sourceCurrency
  }
  const hint = hit?.sourceHint || hit?.unit
  const raw = String(hit?.raw || '')
  const text = options.text || raw
  const ctx = {
    text,
    lang: options.lang,
    srcConfig: options.srcConfig || options.sourceCurrency,
    sourceCurrency: options.sourceCurrency,
    lockSourceCurrency: options.lockSourceCurrency,
    autoCurrencyRegion: options.autoCurrencyRegion,
    timeZone: options.timeZone,
  }
  // Distinctive prefixes / symbols first
  const fromRaw = disambiguateCurrencySymbol(
    raw.match(
      /US\$|HK\$|NT\$|FJ\$|TT\$|EC\$|BZ\$|RD\$|SI\$|AU\$|CA\$|NZ\$|MX\$|MOP\$|R\$|B\$|A\$|J\$|N\$|L\$|T\$|G\$|Z\$|C\$|S\$|S\/|₹|₩|₫|₱|₺|₴|zł|Kč|₽|฿|៛|₸|€|£|￥|¥|RM|Rp|CHF|FCFA|CFA|лв|lei|Ft|kr\.?|Rs\.?|₨|(?<![A-Za-z])R(?=\s)|\$/i,
    )?.[0] || hint,
    ctx,
  )
  if (fromRaw) return fromRaw
  if (hint && CURRENCY_SYMBOLS[hint] != null && hint !== 'OFF') {
    // Re-disambiguate ambiguous SEK/ZAR/$ defaults from detection
    if (hint === 'SEK' || hint === 'ZAR' || hint === 'USD') {
      const sym = hint === 'SEK' ? 'kr' : hint === 'ZAR' ? 'R' : '$'
      const d = disambiguateCurrencySymbol(sym, ctx)
      if (d) return d
    }
    return hint
  }
  if (/CA\$|C\$|CAD/i.test(raw)) return 'CAD'
  if (/AU\$|A\$|AUD/i.test(raw)) return 'AUD'
  if (/£|GBP/i.test(raw)) return 'GBP'
  if (/€|EUR/i.test(raw)) return 'EUR'
  if (/¥|JPY|円/.test(raw)) return 'JPY'
  if (/￥|CNY|RMB|元/.test(raw)) return 'CNY'
  if (/\$|USD|US\$/i.test(raw)) {
    return disambiguateCurrencySymbol('$', ctx) || 'USD'
  }
  return fallbackSource || 'USD'
}

function resolveHitRate(hit, options) {
  const targetCurrency = options.targetCurrency || 'OFF'
  if (targetCurrency === 'OFF') return null
  const src = fxBaseFromHit(hit, options.sourceCurrency || 'USD', options)
  // Never reuse region exchangeRate when the symbol disagrees with srcConfig.
  if (
    options.exchangeRate != null &&
    src === (options.sourceCurrency || 'USD')
  ) {
    return options.exchangeRate
  }
  return getCrossRate(src, targetCurrency, options.fxCache || null)
}

export function enrichHit(hit, options = {}) {
  const text = options.text || ''
  const window = text.slice(Math.max(0, (hit.start || 0) - 48), (hit.end || 0) + 48)
  const industryMode = options.industryMode || 'auto'
  const targetCurrency = options.targetCurrency || 'OFF'
  const sym = getCurrencySymbol(targetCurrency)
  const strings = options.strings || {}
  const paintCtx = /\b(?:paint|stain|primer|varnish|latex)\b/i.test(window)
  const galFactor =
    options.gallonLitres != null
      ? options.gallonLitres
      : paintCtx
        ? paintGallonLitres(options.srcConfig || options.sourceCurrency || 'US')
        : gallonLitres(options.srcConfig || options.sourceCurrency || 'US')

  const unavailableLabel = () =>
    (strings.fx_unavailable || '{code} unavailable').replace(
      '{code}',
      targetCurrency,
    )

  if (hit.kind === 'price_per_weight') {
    const src = fxBaseFromHit(hit, options.sourceCurrency || 'USD', options)
    const rate = resolveHitRate(hit, options)
    if (hit.unit === 'lb') {
      if (hit.isRange && hit.valueMin != null && hit.valueMax != null) {
        const a = pricePerKg(hit.valueMin, rate == null || targetCurrency === 'OFF' ? 1 : rate).toFixed(2)
        const b = pricePerKg(hit.valueMax, rate == null || targetCurrency === 'OFF' ? 1 : rate).toFixed(2)
        const prefix = targetCurrency === 'OFF' ? getCurrencySymbol(src) : sym
        const label = `${prefix}${a}–${b}/kg`
        return { ...hit, unitResolved: 'lb', label, metricLabel: label }
      }
      if (targetCurrency === 'OFF') {
        const ppk = pricePerKg(hit.value, 1)
        const label = `${getCurrencySymbol(src)}${ppk.toFixed(2)}/kg`
        return { ...hit, unitResolved: 'lb', label, metricLabel: label }
      }
      if (rate == null) {
        const label = unavailableLabel()
        return { ...hit, unitResolved: 'lb', label, metricLabel: label, fxUnavailable: true }
      }
      const ppk = pricePerKg(hit.value, rate)
      const label = `${sym}${ppk.toFixed(2)}/kg`
      return { ...hit, unitResolved: 'lb', label, metricLabel: label }
    }
    if (hit.unit === 'oz') {
      if (targetCurrency === 'OFF') {
        const ppk = pricePerKgFromOz(hit.value, 1)
        const label = `${getCurrencySymbol(src)}${ppk.toFixed(2)}/kg`
        return { ...hit, unitResolved: 'oz', label, metricLabel: label }
      }
      if (rate == null) {
        const label = unavailableLabel()
        return { ...hit, unitResolved: 'oz', label, metricLabel: label, fxUnavailable: true }
      }
      const ppk = pricePerKgFromOz(hit.value, rate)
      const label = `${sym}${ppk.toFixed(2)}/kg`
      return { ...hit, unitResolved: 'oz', label, metricLabel: label }
    }
  }

  if (hit.kind === 'price_per_metric') {
    const src = fxBaseFromHit(hit, options.sourceCurrency || 'USD', options)
    const rate = resolveHitRate(hit, options)
    const denom = hit.unit || 'L'
    const fx = rate == null || targetCurrency === 'OFF' ? 1 : rate
    const prefix = targetCurrency === 'OFF' ? getCurrencySymbol(src) : sym
    if (hit.isRange && hit.valueMin != null && hit.valueMax != null) {
      if (targetCurrency !== 'OFF' && rate == null) {
        const label = unavailableLabel()
        return { ...hit, unitResolved: denom, label, metricLabel: label, fxUnavailable: true }
      }
      const a = (hit.valueMin * fx).toFixed(2)
      const b = (hit.valueMax * fx).toFixed(2)
      const label = `${prefix}${a}–${b}/${denom}`
      return { ...hit, unitResolved: denom, label, metricLabel: label }
    }
    if (targetCurrency === 'OFF') {
      const label = `${getCurrencySymbol(src)}${Number(hit.value).toFixed(2)}/${denom}`
      return { ...hit, unitResolved: denom, label, metricLabel: label }
    }
    if (rate == null) {
      const label = unavailableLabel()
      return { ...hit, unitResolved: denom, label, metricLabel: label, fxUnavailable: true }
    }
    const local = hit.value * rate
    const label = `${sym}${local.toFixed(2)}/${denom}`
    return { ...hit, unitResolved: denom, label, metricLabel: label }
  }

  if (hit.kind === 'price_per_volume') {
    const srcCfg = options.srcConfig || options.sourceCurrency || 'US'
    const litres =
      volumeLitresFactor(hit.unit, srcCfg) ||
      (hit.unit === 'gal' ? galFactor : null)
    if (litres != null) {
      const src = fxBaseFromHit(hit, options.sourceCurrency || 'USD', options)
      const rate = resolveHitRate(hit, options)
      if (targetCurrency === 'OFF') {
        const ppl = pricePerLitre(hit.value, 1, litres)
        const label = `${getCurrencySymbol(src)}${ppl.toFixed(2)}/${litreLabel(strings)}`
        return { ...hit, unitResolved: hit.unit, label, metricLabel: label }
      }
      if (rate == null) {
        const label = unavailableLabel()
        return {
          ...hit,
          unitResolved: hit.unit,
          label,
          metricLabel: label,
          fxUnavailable: true,
        }
      }
      const ppl = pricePerLitre(hit.value, rate, litres)
      const label = `${sym}${ppl.toFixed(2)}/${litreLabel(strings)}`
      return { ...hit, unitResolved: hit.unit, label, metricLabel: label }
    }
  }

  if (hit.kind === 'price_per_area' && (hit.unit === 'sq_ft' || hit.unit === 'sqft')) {
    const src = fxBaseFromHit(hit, options.sourceCurrency || 'USD', options)
    const rate = resolveHitRate(hit, options)
    if (targetCurrency === 'OFF') {
      const ppm = pricePerSqM(hit.value, 1)
      const label = `${getCurrencySymbol(src)}${ppm.toFixed(2)}/m²`
      return { ...hit, unitResolved: 'sq_ft', label, metricLabel: label }
    }
    if (rate == null) {
      const label = unavailableLabel()
      return { ...hit, unitResolved: 'sq_ft', label, metricLabel: label, fxUnavailable: true }
    }
    const ppm = pricePerSqM(hit.value, rate)
    const label = `${sym}${ppm.toFixed(2)}/m²`
    return { ...hit, unitResolved: 'sq_ft', label, metricLabel: label }
  }

  // Only currency symbol/code amounts get FX — never mph/speed/etc.
  if (hit.kind === 'currency') {
    const regionSrc = options.sourceCurrency || 'USD'
    const src = fxBaseFromHit(hit, regionSrc, options)
    if (hit.isRange && hit.valueMin != null && hit.valueMax != null) {
      if (targetCurrency === 'OFF') {
        const label = `${getCurrencySymbol(src)}${Number(hit.valueMin).toFixed(2)}–${Number(hit.valueMax).toFixed(2)}`
        return { ...hit, label, metricLabel: label }
      }
      const rateOpts =
        src === regionSrc
          ? { ...options, sourceCurrency: src }
          : { ...options, sourceCurrency: src, exchangeRate: undefined }
      const rate = resolveHitRate(hit, rateOpts)
      if (rate == null) {
        const label = unavailableLabel()
        return { ...hit, label, metricLabel: label, fxUnavailable: true }
      }
      const label = `${sym}${(hit.valueMin * rate).toFixed(2)}–${(hit.valueMax * rate).toFixed(2)}`
      return { ...hit, label, metricLabel: label }
    }
    if (targetCurrency === 'OFF') {
      const label = `${getCurrencySymbol(src)}${Number(hit.value).toFixed(2)}`
      return { ...hit, label, metricLabel: label }
    }
    // Drop region exchangeRate when symbol overrides srcConfig FX base.
    const rateOpts =
      src === regionSrc
        ? { ...options, sourceCurrency: src }
        : { ...options, sourceCurrency: src, exchangeRate: undefined }
    const rate = resolveHitRate(hit, rateOpts)
    if (rate == null) {
      // Never silently keep source currency when a target FX was requested.
      const label = unavailableLabel()
      return { ...hit, label, metricLabel: label, fxUnavailable: true }
    }
    const local = hit.value * rate
    const label = `${sym}${local.toFixed(2)}`
    return { ...hit, label, metricLabel: label }
  }

  if (hit.kind === 'apparel') {
    const label = getConversionResult(hit.value, hit.unit, null, options)
    return { ...hit, label, metricLabel: label }
  }

  const srcCfg = options.srcConfig || options.sourceCurrency || 'US'
  const resolvedOcc = resolveIndustryAndOccasion({
    ...options,
    srcConfig: srcCfg,
    industryMode,
    text: options.text || window,
  })
  const occasion = resolvedOcc.occasion
  const industryResolved = resolvedOcc.industryMode
  const occasionDefaults =
    options.occasionDefaults ||
    resolveOccasionDefaults(srcCfg, occasion, { text: options.text || window })

  let unitResolved =
    hit.unit === 'height_in'
      ? 'height_in'
      : resolveOzUnit(hit.unit, window, industryResolved, occasion)

  if (unitResolved === 'oven_temp_bare' || hit.unit === 'oven_temp_bare') {
    // UK bare oven → °C; CA ≤260→°C, ≥275→°F; US → °F
    // For ranges, use the midpoint (Bake at 350-375°)
    const v = Number(hit.isRange ? (Number(hit.valueMin) + Number(hit.valueMax)) / 2 : hit.value)
    const region = String(srcCfg).toUpperCase()
    if (region === 'UK' || region === 'GB') {
      unitResolved = 'celsius'
    } else if (region === 'CA') {
      unitResolved = v >= 275 ? 'fahrenheit' : 'celsius'
    } else {
      unitResolved = 'fahrenheit'
    }
  } else if (unitResolved === 'temp_bare') {
    const v = Number(hit.isRange ? (Number(hit.valueMin) + Number(hit.valueMax)) / 2 : hit.value)
    const region = String(srcCfg).toUpperCase()
    // Thermostat / fever heuristics (CA): room/body-like values are °F
    if (/\b(?:thermostat|fever|body\s*temp)\b/i.test(window)) {
      unitResolved = v >= 50 ? 'fahrenheit' : 'celsius'
    } else if (
      occasion === 'weather_temp' ||
      /\b(?:high|low|today|forecast|weather|feels\s*like)\b/i.test(window)
    ) {
      // Weather: US → °F. CA/UK: ≥50 → °F (High 72°), else °C (High 5°)
      if (region === 'US') unitResolved = 'fahrenheit'
      else unitResolved = v >= 50 ? 'fahrenheit' : 'celsius'
    } else if (occasionDefaults.tempBare === 'C' || isMetricContext(srcCfg, occasion)) {
      unitResolved = 'celsius'
    } else {
      unitResolved = bareTempUnit(srcCfg) === 'celsius' ? 'celsius' : 'fahrenheit'
    }
  } else if (unitResolved === 'speed_limit' || hit.unit === 'speed_limit') {
    unitResolved = 'speed_limit'
  }
  if (unitResolved === 'tonne' || hit.unit === 'tonne') {
    unitResolved = 'tonne'
  }
  if (unitResolved === 'short_ton') {
    unitResolved = bareTonUnit(srcCfg)
  }

  // Outside USCAUK: gal/cup/fl oz use US customary (fix16c). Inside: existing rules.
  const outsideUscauk = !isUscaukContext({ ...options, srcConfig: srcCfg })
  // Beverage cans labeled "16 oz" use US fl oz (473 ml) even in UK/CA regions.
  const forceUsFlOz =
    unitResolved === 'fl_oz' &&
    (outsideUscauk ||
      occasion === 'bar_beer' ||
      occasion === 'grocery_beverage' ||
      /\b(?:beer|soda|coffee|cola|can|bottle)\b/i.test(window))

  // CA paint cans → US gal (3.785 L) even though CA liquid heritage is imperial
  const paintGal =
    (unitResolved === 'gal' || hit.unit === 'gal') &&
    /\b(?:paint|stain|primer|varnish|latex)\b/i.test(window)

  // R20: lumber `2 × 4 in` → one `5.08 × 10.16 cm` label
  if (hit.unit === 'lumber_in' || unitResolved === 'lumber_in') {
    const aIn = Number(hit.dimA ?? hit.value)
    const bIn = Number(hit.dimB ?? hit.valueB)
    const fmt = (inches) => {
      const cm = inches * IN_M * 100
      return formatNumber(cm, 2, {
        numberLocale: options.numberLocale || options.lang || '',
        keepTrailingZeros: false,
      })
    }
    if (Number.isFinite(aIn) && Number.isFinite(bIn)) {
      const label = `${fmt(aIn)} × ${fmt(bIn)} cm`
      return { ...hit, unitResolved: 'lumber_in', label, metricLabel: label }
    }
  }

  // "$3.99 5 lb" → weight alone; do NOT attach nearby standalone $ as unit price.
  // Only price_per_* patterns carry unit prices.
  const label = getConversionResult(hit.value, unitResolved, null, {
    ...options,
    textContext: window,
    industryMode: industryResolved,
    occasion,
    attachPrice: false,
    gallonLitres: outsideUscauk
      ? gallonLitres('US')
      : paintGal
        ? paintGallonLitres(srcCfg)
        : options.gallonLitres != null
          ? options.gallonLitres
          : gallonLitres(srcCfg),
    flOzMl: forceUsFlOz || outsideUscauk ? FL_OZ_ML : undefined,
    cupLitres: outsideUscauk
      ? cupLitres('US')
      : options.cupLitres != null
        ? options.cupLitres
        : cupLitres(srcCfg, { text: window }),
    isRange: !!hit.isRange,
    valueMin: hit.valueMin,
    valueMax: hit.valueMax,
    sourceCurrency:
      options.sourceCurrency ||
      (window.match(/£|GBP/i) ? 'GBP' : options.sourceCurrency || 'USD'),
  })
  return {
    ...hit,
    unitResolved,
    label,
    metricLabel: label,
  }
}

/**
 * Infer unit price from nearby pack price + size (e.g. "$5.99 16 oz").
 */
export function synthesizePackUnitPrices(hits, text = '') {
  const out = []
  const rawText = String(text || '')
  const currencies = hits.filter((h) => h.kind === 'currency')
  const sizes = hits.filter(
    (h) =>
      h.kind === 'unit' &&
      ['lb', 'oz', 'gal', 'pint', 'quart', 'fl_oz'].includes(h.unit),
  )
  for (const size of sizes) {
    const money = currencies.find((c) => {
      if (Math.abs((c.start || 0) - (size.start || 0)) >= 40) return false
      // R14: never stitch price + size across a newline (OCR line noise)
      const lo = Math.min(c.end || 0, size.end || 0)
      const hi = Math.max(c.start || 0, size.start || 0)
      if (lo < hi && /\n/.test(rawText.slice(lo, hi))) return false
      // Also skip when money already looks like a unit price ($3.99/lb)
      if (/\/\s*(?:lbs?|lb|oz|kg|g)\b/i.test(c.raw || '')) return false
      return true
    })
    if (!money) continue
    // Skip if an explicit price_per_* already covers this span
    if (
      hits.some(
        (h) =>
          (h.kind === 'price_per_weight' || h.kind === 'price_per_volume') &&
          overlap(h.start, h.end, Math.min(money.start, size.start), Math.max(money.end, size.end)),
      )
    ) {
      continue
    }
    const perUnit = money.value / size.value
    const isVol = ['gal', 'pint', 'quart', 'fl_oz'].includes(size.unit)
    out.push({
      start: Math.min(money.start, size.start),
      end: Math.max(money.end, size.end),
      raw: `${money.raw} / ${size.raw}`.replace(/\s+/g, ' '),
      value: perUnit,
      unit: size.unit,
      kind: isVol ? 'price_per_volume' : 'price_per_weight',
      sourceHint: money.sourceHint || money.unit || null,
      fromPack: true,
    })
  }
  return out
}

/** True when mph OCR is a posted limit sign (not wind / gust / walk / car max). */
export function isSpeedLimitMphContext(text, hit) {
  const rawText = String(text || '')
  const win = rawText.slice(Math.max(0, (hit?.start || 0) - 48), (hit?.end || 0) + 48)
  const blob = `${win} ${rawText}`
  // Precise (non-table) weather / vehicle / walking / accel contexts
  if (
    /\b(?:winds?|gusts?|walk|hurricane|storm|gale|breeze|0\s*[-–—]\s*60|accel|performance|top\s*speed)\b/i.test(
      blob,
    )
  ) {
    return false
  }
  // Car / vehicle max (rating) — precise, not posted limit (R16)
  if (/\b(?:cars?|vehicles?|auto(?:motive)?)\s+max(?:imum)?(?:\s+speeds?)?\b/i.test(blob)) {
    return false
  }
  // Purchase-cap phrasing after Limit/Max
  if (
    /\b(?:max(?:imum)?|limit|posted)\s+\d+(?:\.\d+)?\s*(?:per|each|items?|packs?|customers?|households?)\b/i.test(
      blob,
    )
  ) {
    return false
  }
  const hitRaw = String(hit?.raw || '')
  // R20 supplement: multiline with SPEED LIMIT → posted table (45→70, 35→60)
  if (/\bspeed\s*limits?\b/i.test(rawText) && /\b\d+(?:\.\d+)?\s*MPH\b/i.test(hitRaw)) {
    return true
  }
  // R18 supplement: multiline uppercase `N MPH` without SPEED LIMIT → exact km/h
  // (must not inherit table from a sibling MAX SPEED line).
  if (/\r|\n/.test(rawText) && /\b\d+(?:\.\d+)?\s*MPH\b/.test(hitRaw)) {
    return false
  }
  // R17: all-caps road-sign MAX SPEED uses the table — only for that hit / local window,
  // never force every mph token in the same OCR blob onto the plate table.
  if (/\bMAX(?:IMUM)?\s+SPEEDS?\b/.test(hitRaw)) return true
  if (/\bMAX(?:IMUM)?\s+SPEEDS?\s*:?\s*-?\d+(?:\.\d+)?\b/.test(win) && /\bMAX(?:IMUM)?\s+SPEEDS?\b/.test(win)) {
    // Window contains the MAX SPEED span itself (not merely a distant sibling)
    const maxNear = win.search(/\bMAX(?:IMUM)?\s+SPEEDS?\b/)
    const hitAt = win.indexOf(hitRaw)
    if (maxNear >= 0 && (hitAt < 0 || Math.abs(maxNear - hitAt) <= 24)) return true
  }
  if (/\bmax(?:imum)?\s+speeds?\b/i.test(blob)) return false
  // R16: standalone single-line `N MPH` / `N mph` plate → table
  // (R18s item 2: lone lowercase `30 mph` stays table)
  if (/^\s*-?\d+(?:\.\d+)?\s*(?:mph|mi\/h)\s*$/i.test(rawText.trim())) return true
  return (
    /\bspeed\s*limits?\b/i.test(win) ||
    /\b(?:posted\s+)?(?:speed\s*)?limits?\b/i.test(win) ||
    /\b(?:Limit|LIMIT|Posted)\s+\d+/i.test(win) ||
    /\b(?:MAX(?:IMUM)?|Max(?:imum)?)\s+\d+/i.test(win) ||
    /\bmph\s*(?:speed\s*)?limits?\b/i.test(win) ||
    /\bmph\s*zones?\b/i.test(win)
  )
}

/**
 * R16: integer limit table for posted-limit / sign / standalone N MPH / MAX SPEED.
 * Wind, gusts, walk, hurricane, car max → precise km/h.
 * Outside US/CA/UK: never use the table (mph stays precise; bare signs dropped).
 */
export function shouldUseSpeedLimitTable(text, hit, options = {}) {
  const region = String(options.srcConfig || options.sourceCurrency || '').toUpperCase()
  if (region === 'CA') return false
  // R16 supplement 2: non-USCAUK mph is always precise
  if (!isUscaukContext({ ...options, srcConfig: region })) return false
  const industryMode = options.industryMode || 'auto'
  if (industryMode === 'weather') return false
  const rawText = String(text || '')
  if (hit?.isRange) return false
  if (hit?.unit === 'speed_limit') {
    // Weather / car-max must never use the posted table
    if (/\b(?:winds?|gusts?|walk|hurricane|storm|gale|breeze)\b/i.test(rawText)) return false
    if (/\b(?:cars?|vehicles?|auto(?:motive)?)\s+max(?:imum)?(?:\s+speeds?)?\b/i.test(rawText)) {
      return false
    }
    if (
      /\b(?:max(?:imum)?|limit|posted)\s+\d+(?:\.\d+)?\s*(?:per|each|items?|packs?|customers?|households?)\b/i.test(
        rawText,
      )
    ) {
      return false
    }
    return true
  }
  if (hit?.unit === 'mph') {
    return isSpeedLimitMphContext(rawText, hit)
  }
  return false
}

/**
 * R15 default: bare digits alone are never speed limits.
 * R23: when a red-circle (or equivalent) sign layout was detected, bare posted digits
 * must become LIMIT N at the rule layer so digits-read cannot yield empty results.
 */
export function bareSpeedLimitEligible(options = {}) {
  return !!(options?.signLayout?.found || options?.redCircleSign || options?.forcePostedDigit)
}

/**
 * Promote bare OCR digits to LIMIT N when red-circle layout is known.
 * R27: never invent a confident LIMIT from incomplete single digits
 * (OOF 30 → OCR `2` must not silently become LIMIT 20).
 */
export function promotePostedDigitText(text, options = {}) {
  const raw = String(text || '').trim()
  if (!bareSpeedLimitEligible(options)) return raw
  if (/\b(?:limit|speed\s*limit|max(?:imum)?\s+speed|mph)\b/i.test(raw)) return raw
  if (options?.incompletePostedDigit) return raw
  const recovered = recoverPostedDigitFromOcrJunk(raw)
  if (recovered == null) return raw
  // Known-low confidence single-digit reads stay raw (incomplete / OOF partial)
  const stripped = raw.replace(/^[([{]\s*/, '').replace(/\s*[)\]}.,;:]*$/, '')
  if (
    String(recovered).length === 1 &&
    /^\d$/.test(stripped) &&
    options?.allowIncompleteSingleDigit !== true
  ) {
    const conf = Number(options?.minSymbolConfidence ?? options?.minWordConfidence)
    if (Number.isFinite(conf) && conf < 85) return raw
  }
  return `LIMIT ${recovered}`
}

/** Canonical conversion string — must equal UI OCR text (R27). */
export function resolveConversionText(text, options = {}) {
  let t = promotePostedDigitText(normalizeOcrText(text), options)
  // CA lumber class: bare `2x4` / `2 × 4` → convertible lumber dims (shutter regression)
  if (options.caSituation === 'lumber' || options.caLumber) {
    t = String(t || '')
      .replace(/\b(\d)\s*[x×X]\s*(\d)\s*(?:in(?:ch(?:es)?)?|["”″])?\b/g, (_, a, b) => `${a} × ${b} in`)
      .replace(/\b(\d+)x(\d+)In\b/gi, (_, a, b) => `${a} × ${b} in`)
  }
  return t
}

export function analyzeText(text, options = {}) {
  text = resolveConversionText(text, options)
  const base = detectUnits(text, { ...options, text })
  const packed = synthesizePackUnitPrices(base, text)
  const srcCfg = options.srcConfig || options.sourceCurrency || 'US'
  const region = String(srcCfg).toUpperCase()
  const resolvedOcc = resolveIndustryAndOccasion({
    ...options,
    srcConfig: srcCfg,
    text,
  })
  const industryMode = resolvedOcc.industryMode
  const occasion = options.occasion || resolvedOcc.occasion
  let combined = [...base, ...packed]
  // R15/R16: remap mph ↔ speed_limit only for true posted-limit contexts (US/UK)
  const remapped = combined.map((h) => {
    if (h.kind !== 'unit') return h
    const useTable = shouldUseSpeedLimitTable(text, h, {
      ...options,
      srcConfig: srcCfg,
      industryMode,
    })
    if (h.unit === 'mph' && useTable) return { ...h, unit: 'speed_limit' }
    // CA posted limits are already km/h — keep speed_limit identity (do not treat as mph)
    // Outside USCAUK: demote speed_limit → mph only when explicit mph token present; else drop later
    if (h.unit === 'speed_limit' && !useTable && region !== 'CA') {
      if (/\bmph\b|\bmi\/h\b/i.test(h.raw || '') || /\bmph\b|\bmi\/h\b/i.test(text)) {
        return { ...h, unit: 'mph' }
      }
      // Bare Max/Limit/sign digits outside USCAUK are not explicit — keep as speed_limit for filter drop
      if (!isUscaukContext({ ...options, srcConfig: srcCfg })) return h
      return { ...h, unit: 'mph' }
    }
    return h
  })
  // R17: posted-sign digits beat bare inches; red-circle/square OCR " junk ≠ inches (R16)
  const signSpeedSpans = remapped
    .filter((h) => h.unit === 'speed_limit')
    .map((h) => [h.start, h.end])
  const withoutSignInches = remapped.filter((h) => {
    if (h.unit !== 'in' && h.unit !== 'height_in') return true
    const win = text.slice(Math.max(0, h.start - 28), h.end + 12)
    // OCR often adds " on UK red-circle / US square plates — never treat as inches
    if (/\b(?:(?:red\s*)?circles?|squares?)\b/i.test(win) || /\b(?:(?:red\s*)?circles?|squares?)\b/i.test(text)) {
      return false
    }
    if (
      !/\b(?:speed\s*limits?|LIMIT|Limit|Posted|MAX\s+SPEED|MAXIMUM\s+SPEED|mph\s*zones?)\b/i.test(
        text,
      )
    ) {
      return true
    }
    // Drop inch hits that overlap a sign-digit span
    const overlaps = signSpeedSpans.some(([a, b]) => h.start < b && h.end > a)
    if (overlaps) return false
    return true
  })
  const hits = withoutSignInches
    .filter((h) => {
      const sanity = ocrSanityCheck(text, h, {
        numberLocale: options.numberLocale || options.lang || options.locale || srcCfg,
        lang: options.lang,
        locale: options.locale,
        wordConfidence: options.wordConfidence ?? h.confidence ?? null,
        meanConfidence: options.meanConfidence ?? null,
      })
      if (sanity.reject) return false
      return true
    })
    .sort((a, b) => a.start - b.start)
  // occasion already resolved above for non-USCAUK (null); USCAUK may infer
  const occasionDefaults = resolveOccasionDefaults(srcCfg, occasion, { text })
  const regionOpts = { ...options, srcConfig: srcCfg, manualSrc: options.manualSrc }
  // Remap short-token / Rs currency unit to locked manual source (K→ZMW, Rs→INR, …)
  const lockedSrc =
    options.lockSourceCurrency &&
    options.sourceCurrency &&
    String(options.sourceCurrency).toUpperCase() !== 'OFF'
      ? String(options.sourceCurrency).toUpperCase()
      : String(options.manualSourceCurrency || options.sourceCurrencyConfig || 'OFF').toUpperCase()
  // R20: do not remap banned short tokens (Q/MT/K/…) to locked ISO — those stay non-money.
  const withSourceRemap = hits.map((h) => {
    if (h.kind !== 'currency' || !lockedSrc || lockedSrc === 'OFF') return h
    const raw = String(h.raw || '')
    // Locked INR accepts Rs / ₨ even when detection tagged PKR
    if (
      lockedSrc === 'INR' &&
      /Rs\.?|₨|₹/i.test(raw) &&
      (h.unit === 'PKR' || h.unit === 'INR')
    ) {
      return { ...h, unit: 'INR', sourceHint: 'INR' }
    }
    // R22 locked-symbol: bare `$`/`£`/`¥` remap unit to locked ISO when that lock uses the symbol
    if (h.unit && h.unit !== lockedSrc) {
      const bareDollar = /(?<![A-Za-z])(?:\$|＄)/.test(raw) && !/[A-Za-z](?:\$|＄)/.test(raw)
      const barePound = /£/.test(raw) && !/\b(?:GBP|FKP|GIP|SHP)\b/i.test(raw)
      const bareYen = /[¥￥]/.test(raw)
      // R24: every locked source that lists bare `$` / `£` / yen glyphs
      const dollarLocks = new Set([
        'USD',
        'CAD',
        'AUD',
        'NZD',
        'MXN',
        'KYD',
        'BMD',
        'BSD',
        'CVE',
        'SGD',
        'HKD',
        'TWD',
        'ARS',
        'BBD',
        'BND',
        'BZD',
        'CLP',
        'COP',
        'DOP',
        'FJD',
        'GYD',
        'JMD',
        'LRD',
        'NAD',
        'SBD',
        'SRD',
        'TTD',
        'UYU',
        'XCD',
      ])
      const poundLocks = new Set(['GBP', 'FKP', 'GIP', 'SHP', 'SSP'])
      const yenLocks = new Set(['JPY', 'CNY'])
      if (bareDollar && dollarLocks.has(lockedSrc)) {
        return { ...h, unit: lockedSrc, sourceHint: lockedSrc }
      }
      if (barePound && poundLocks.has(lockedSrc) && (h.unit === 'GBP' || poundLocks.has(h.unit))) {
        return { ...h, unit: lockedSrc, sourceHint: lockedSrc }
      }
      if (bareYen && yenLocks.has(lockedSrc) && yenLocks.has(h.unit)) {
        return { ...h, unit: lockedSrc, sourceHint: lockedSrc }
      }
    }
    return h
  })

  return filterHitsForRegionPolicy(withSourceRemap, text, regionOpts)
    .filter((h) => {
      // R13 #5: place+number miles only for US/UK
      if (h.placeDistance && region === 'CA') return false
      return true
    })
    .filter((h) => {
      const money =
        h.kind === 'currency' ||
        h.kind === 'price_per_weight' ||
        h.kind === 'price_per_volume' ||
        h.kind === 'price_per_metric' ||
        h.kind === 'price_per_area'
      if (!money) return true
      if (!currencyHitAllowed(h, options, text)) return false
      if (h.kind !== 'currency') return true
      // Currency bubbles: explicit include, or FX path active (target + source ready)
      if (options.includeCurrencyHits === true) return true
      if (options.includeCurrencyHits === false) return false
      const targetOn = String(options.targetCurrency || 'OFF').toUpperCase() !== 'OFF'
      const sourceReady =
        options.autoCurrencyRegion === true ||
        (options.lockSourceCurrency === true &&
          String(options.sourceCurrency || 'OFF').toUpperCase() !== 'OFF')
      return targetOn && sourceReady
    })
    .filter((h) => {

      // Already-metric contexts: drop bare imperial defaults that would mis-convert
      if (!occasionDefaults.skipImperialDefaults) return true
      if (h.kind === 'price_per_volume' && h.unit === 'gal' && /fuel_price/.test(occasion || '')) {
        // CA/UK fuel is /L — ignore bare /gal unless region is US
        return String(srcCfg).toUpperCase() === 'US'
      }
      if (h.unit === 'temp_bare' && isMetricContext(srcCfg, occasion)) {
        // Keep bare ° but enrich as Celsius pass-through (handled in enrichHit)
        return true
      }
      return true
    })
    // R12/R14/R16/R18: already-SI unit hits — no metric same-value / g↔kg bubbles.
    // Keep price_per_metric (e.g. HUF/kg, ¢/kg) — only drop kind==='unit' mass.
    .filter((h) => {
      if (
        h.unit === 'litre' ||
        h.unit === 'liter' ||
        h.unit === 'ml' ||
        h.unit === 'km_h' ||
        h.unit === 'kmh' ||
        h.unit === 'kph'
      ) {
        return false
      }
      if (
        h.kind === 'unit' &&
        (h.unit === 'g' ||
          h.unit === 'kg' ||
          h.unit === 'gram' ||
          h.unit === 'grams' ||
          h.unit === 'kilogram' ||
          h.unit === 'kilograms')
      ) {
        return false
      }
      return true
    })
    .map((hit) =>
      enrichHit(hit, {
        ...options,
        text,
        occasion,
        occasionDefaults,
      }),
    )
    .filter(Boolean)
}

/** Pure bubble layout: nudge by measured pixel boxes; wrap/offset when vertically capped. */
export function resolveBubbleLayout(items, host = { width: 390, height: 500 }) {
  const placed = []
  const hostH = Math.max(1, host.height || 500)
  const hostW = Math.max(1, host.width || 390)
  const pad = 4
  // Keep bubbles clear of the in-viewport status strip (~bottom 12%).
  const statusReservePct = 12

  const overlapsAny = (rect) => placed.some((p) => rectsOverlapPure(rect, p, pad))
  const toRect = (leftPct, topPct, w, h) => {
    const left = (leftPct / 100) * hostW
    const top = (topPct / 100) * hostH
    return { left, top, right: left + w, bottom: top + h }
  }

  for (const it of items) {
    let w = Math.min(it.widthPx ?? 80, hostW * 0.85)
    let h = Math.min(it.heightPx ?? 28, hostH * 0.4)
    let chosen = null

    // Try preferred size, then shrink width if the host is too dense to pack.
    for (let shrink = 0; shrink < 4 && !chosen; shrink++) {
      if (shrink) w = Math.max(36, w * 0.75)
      const maxLeftPct = Math.max(2, 100 - (w / hostW) * 100 - 1)
      const maxTopPct = Math.max(2, 100 - (h / hostH) * 100 - 1 - statusReservePct)
      const stepY = ((h + pad + 2) / hostH) * 100
      const stepX = ((w + pad + 2) / hostW) * 100
      let leftPct = Math.min(maxLeftPct, Math.max(2, it.leftPct ?? 50))
      let topPct = Math.min(maxTopPct, Math.max(2, it.topPct ?? 20))

      for (let col = 0; col < 12 && !chosen; col++) {
        const colLeft =
          col === 0
            ? leftPct
            : col % 2 === 1
              ? Math.max(2, leftPct - Math.ceil(col / 2) * stepX)
              : Math.min(maxLeftPct, leftPct + Math.ceil(col / 2) * stepX)
        const t0 = col === 0 ? topPct : Math.min(topPct, 8)
        for (let row = 0; row < 20; row++) {
          const trialTop = Math.min(maxTopPct, t0 + row * stepY)
          const rect = toRect(colLeft, trialTop, w, h)
          if (!overlapsAny(rect)) {
            chosen = { leftPct: colLeft, topPct: trialTop, rect, w, h }
            break
          }
          if (trialTop >= maxTopPct) break
        }
      }

      if (!chosen) {
        outer: for (let y = 2; y <= maxTopPct; y += Math.max(1.5, stepY / 2)) {
          for (let x = 2; x <= maxLeftPct; x += Math.max(1.5, stepX / 2)) {
            const rect = toRect(x, y, w, h)
            if (!overlapsAny(rect)) {
              chosen = { leftPct: x, topPct: y, rect, w, h }
              break outer
            }
          }
        }
      }
    }

    if (!chosen) {
      const maxLeftPct = Math.max(2, 100 - (w / hostW) * 100 - 1)
      const maxTopPct = Math.max(2, 100 - (h / hostH) * 100 - 1 - statusReservePct)
      const leftPctFinal = 2 + (placed.length % 3) * Math.max(8, (w / hostW) * 50)
      const topPctFinal = Math.min(
        maxTopPct,
        2 + Math.floor(placed.length / 3) * Math.max(4, (h / hostH) * 100 + 2),
      )
      chosen = {
        leftPct: Math.min(maxLeftPct, leftPctFinal),
        topPct: topPctFinal,
        rect: toRect(Math.min(maxLeftPct, leftPctFinal), topPctFinal, w, h),
        w,
        h,
      }
    }

    placed.push(chosen.rect)
    it.leftPct = chosen.leftPct
    it.topPct = chosen.topPct
    it.widthPx = chosen.w
    it.heightPx = chosen.h
  }
  return items
}

function rectsOverlapPure(a, b, pad = 4) {
  return !(
    a.right + pad <= b.left ||
    a.left - pad >= b.right ||
    a.bottom + pad <= b.top ||
    a.top - pad >= b.bottom
  )
}

/**
 * When OCR word boxes are missing (Manual Analyze), synthesize per-hit
 * content-normalized boxes so conversion chips sit beside word regions.
 */
export function synthesizeBoxesFromHits(hits = []) {
  const n = Math.max(1, hits.length)
  const top = 0.2
  const gap = Math.min(0.1, 0.55 / n)
  const boxH = Math.min(0.07, gap * 0.7)
  return hits.map((hit, i) => {
    const y0 = top + i * gap
    return {
      x0: 0.1,
      y0,
      x1: 0.48,
      y1: y0 + boxH,
      label: hit.raw || hit.label || `hit-${i}`,
      synthetic: true,
    }
  })
}

/** object-contain letterbox geometry for overlay mapping. */
export function objectContainRect(containerW, containerH, contentW, contentH) {
  const scale = Math.min(containerW / contentW, containerH / contentH)
  const dispW = contentW * scale
  const dispH = contentH * scale
  return {
    scale,
    dispW,
    dispH,
    offsetX: (containerW - dispW) / 2,
    offsetY: (containerH - dispH) / 2,
  }
}

/** Map content-normalized box → element-normalized box (letterbox-aware). */
export function mapContentBoxToElement(box, contentW, contentH, elementW, elementH) {
  const lb = objectContainRect(elementW, elementH, contentW, contentH)
  const map = (nx, ny) => ({
    x: (lb.offsetX + nx * contentW * lb.scale) / elementW,
    y: (lb.offsetY + ny * contentH * lb.scale) / elementH,
  })
  const p0 = map(box.x0 ?? 0, box.y0 ?? 0)
  const p1 = map(box.x1 ?? 0, box.y1 ?? 0)
  return { ...box, x0: p0.x, y0: p0.y, x1: p1.x, y1: p1.y }
}

if (typeof window !== 'undefined') {
  window.CAMetricEngine = {
    convertUnit,
    detectUnits,
    resolveOzUnit,
    getConversionResult,
    getCachedRate,
    getCrossRate,
    getCurrencySymbol,
    sourceCurrency,
    fetchFxRates,
    readFxCache,
    writeFxCache,
    utcDateKey,
    enrichHit,
    analyzeText,
    formatNumber,
    parseNumber,
    parseQuantity,
    usesDotThousands,
    combineLbOzHits,
    GAS_MARK_C,
    SPEED_LIMIT_MPH_KMH,
    convertSpeedLimitMph,
    combineHeightHits,
    pricePerKg,
    pricePerKgFromOz,
    pricePerLitre,
    pricePerSqM,
    SQFT_PER_M2,
    convertUsShoeMen,
    convertUsShoeWomen,
    convertUsShoe,
    convertUkShoe,
    convertUsDress,
    gallonLitres,
    paintGallonLitres,
    pintLitres,
    cupLitres,
    CUP_L_FDA,
    localeCurrencyHint,
    shouldAutoSourceCurrency,
    otherGeoSourceCurrency,
    resolveFxSourceOptions,
    mpgFactor,
    bareTonUnit,
    bareTempUnit,
    combineStoneHits,
    quartLitres,
    flOzMl,
    regionPreset,
    inferRegionPreset,
    REGION_PRESETS,
    SCENE_PRESETS,
    hitAllowedByIndustry,
    INDUSTRY_POOLS,
    synthesizeBoxesFromHits,
    synthesizePackUnitPrices,
    shouldUseSpeedLimitTable,
    isSpeedLimitMphContext,
    bareSpeedLimitEligible,
    normalizeOcrText,
    resolveBubbleLayout,
    fxBaseFromHit,
    fxIsFresh,
    fxSourceName,
    fxRateAvailable,
    FX_STALE_MS,
    FX_REQUIRED_TARGETS,
    TARGET_FX_CURRENCIES,
    LANG_REGION_CURRENCIES,
    CURRENCY_META,
    FX_API_FALLBACKS,
    NUMBER_CAPTURE,
    objectContainRect,
    mapContentBoxToElement,
    litreLabel,
    euCnLabel,
    dressLabel,
    DETECTION_RULES,
    FX_API_URL,
    LB_KG,
    OZ_G,
    FL_OZ_ML,
    GAL_L,
    GAL_L_US,
    GAL_L_UK,
    MI_KM,
  }
}
