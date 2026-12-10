/**
 * CAMetric conversion + detection engine (PROMPT_SPEC / Q6–Q7).
 * Completes truncated regexes from the Google AI plan with full robust patterns.
 */

export const LB_KG = 0.45359237
export const OZ_G = 28.349523125
export const FL_OZ_ML = 29.5735295625
export const GAL_L = 3.785411784
export const MI_KM = 1.609344
export const IN_M = 0.0254
export const FT_M = 0.3048
export const YD_M = 0.9144
export const CUP_L = 0.2365882365
export const TBSP_L = 0.01478676478125
export const TSP_L = 0.00492892159375
export const PINT_L = 0.473176473
export const QUART_L = 0.946352946

/** Spec price formula uses 0.4536 (PROMPT_SPEC / Q7). */
export const LB_KG_PRICE = 0.4536

const FX_CACHE_KEY = 'cametric.fx.usd.v1'

export const CURRENCY_SYMBOLS = {
  OFF: '',
  CNY: '￥',
  JPY: '¥',
  EUR: '€',
  TWD: '$',
  USD: '$',
  GBP: '£',
}

export function getCurrencySymbol(code) {
  return CURRENCY_SYMBOLS[code] || code || ''
}

export function formatNumber(n, digits) {
  if (!Number.isFinite(n)) return '—'
  if (digits != null) return Number(n).toFixed(digits)
  const abs = Math.abs(n)
  let d
  if (abs >= 100) d = 1
  else if (abs >= 10) d = 2
  else if (abs >= 1) d = 2
  else if (abs >= 0.1) d = 2
  else d = 3
  return n.toFixed(d).replace(/\.?0+$/, '')
}

export function parseNumber(raw) {
  if (raw == null) return null
  const normalized = String(raw).replace(/,/g, '')
  const n = Number.parseFloat(normalized)
  return Number.isFinite(n) ? n : null
}

/**
 * convertUnit(rawValue, unitType) → { value, unit, toFixed, category, ... }
 * Returned object supports metricValue.toFixed(2) style usage via toFixed method
 * and `.unit` for Q7 getConversionResult.
 */
export function convertUnit(rawValue, unitType) {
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
      if (Math.abs(kg) >= 0.5) return make(kg, 'kg', { category: 'weight', kg, jin: kg / 0.5 })
      return make(kg * 1000, 'g', { category: 'weight', kg, jin: kg / 0.5 })
    }
    case 'oz':
    case 'ounce':
    case 'ounces': {
      const g = value * OZ_G
      const kg = g / 1000
      if (Math.abs(g) >= 500) return make(kg, 'kg', { category: 'weight', kg, jin: kg / 0.5 })
      return make(g, 'g', { category: 'weight', kg, jin: kg / 0.5 })
    }
    case 'fl_oz':
    case 'floz':
    case 'fl oz': {
      const ml = value * FL_OZ_ML
      if (Math.abs(ml) >= 1000) return make(ml / 1000, 'L', { category: 'volume', ml })
      return make(ml, 'ml', { category: 'volume', ml })
    }
    case 'gal':
    case 'gallon':
    case 'gallons': {
      const L = value * GAL_L
      return make(L, 'L', { category: 'volume', liters: L })
    }
    case 'cup':
    case 'cups': {
      const L = value * CUP_L
      return Math.abs(L) >= 1
        ? make(L, 'L', { category: 'volume' })
        : make(L * 1000, 'ml', { category: 'volume' })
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
      const L = value * PINT_L
      return Math.abs(L) >= 1
        ? make(L, 'L', { category: 'volume' })
        : make(L * 1000, 'ml', { category: 'volume' })
    }
    case 'quart':
    case 'quarts': {
      const L = value * QUART_L
      return Math.abs(L) >= 1
        ? make(L, 'L', { category: 'volume' })
        : make(L * 1000, 'ml', { category: 'volume' })
    }
    case 'fahrenheit':
    case 'f':
    case '°f': {
      const c = ((value - 32) * 5) / 9
      return make(c, '°C', { category: 'temperature' })
    }
    case 'mph': {
      return make(value * MI_KM, 'km/h', { category: 'speed' })
    }
    case 'mi':
    case 'mile':
    case 'miles': {
      return make(value * MI_KM, 'km', { category: 'length' })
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
    case 'inches': {
      const m = value * IN_M
      if (Math.abs(m) >= 0.5) return make(m, 'm', { category: 'length' })
      if (Math.abs(m) >= 0.01) return make(m * 100, 'cm', { category: 'length' })
      return make(m * 1000, 'mm', { category: 'length' })
    }
    default:
      return make(value, unit || '?', { category: 'unknown' })
  }
}

/**
 * FULL robust regex catalog (source chat truncated these — completed here).
 * More specific patterns first.
 */
export const DETECTION_RULES = [
  // $X.XX/lb or $X per pound
  {
    kind: 'price_per_weight',
    unit: 'lb',
    regex:
      /(?:USD\s*|US\$\s*|\$\s*)(\d+(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:lbs?\.?|pounds?)\b/gi,
  },
  {
    kind: 'price_per_weight',
    unit: 'oz',
    regex:
      /(?:USD\s*|US\$\s*|\$\s*)(\d+(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:ozs?\.?|ounces?)\b/gi,
  },
  {
    kind: 'price_per_volume',
    unit: 'gal',
    regex:
      /(?:USD\s*|US\$\s*|\$\s*)(\d+(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:gals?\.?|gallons?)\b/gi,
  },
  // Standalone currency amount near units handled separately
  {
    kind: 'currency',
    unit: 'USD',
    regex: /(?:USD\s*|US\$\s*|\$\s*)(\d+(?:\.\d+)?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'fahrenheit',
    regex:
      /(-?\d+(?:\.\d+)?)\s*(?:°\s*[Ff]|degrees?\s*(?:F|Fahrenheit)|Fahrenheit)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'fahrenheit',
    regex: /(-?\d+(?:\.\d+)?)\s*°?\s*F\b/g,
  },
  {
    kind: 'unit',
    unit: 'mph',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:mph|mi\/h|miles?\s*per\s*hours?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'fl_oz',
    regex:
      /(-?\d+(?:\.\d+)?)\s*(?:fl\.?\s*ozs?\.?|fluid\s*ounces?|flozs?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'gal',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:gallons?|gals?\.?)\b/gi,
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
    unit: 'cup',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:cups?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'tbsp',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:tbsps?\.?|tablespoons?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'tsp',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:tsps?\.?|teaspoons?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'lb',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:lbs?\.?|pounds?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'oz',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:ozs?\.?|ounces?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'mi',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:miles?|mi\.?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'yd',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:yards?|yds?\.?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'ft',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:feet|foot|ft\.?)\b/gi,
  },
  {
    kind: 'unit',
    unit: 'in',
    regex: /(-?\d+(?:\.\d+)?)\s*(?:inches|inch|ins?\.?)\b/gi,
  },
  // Apparel / shoe (Q3 suggestion) — US sizes
  {
    kind: 'apparel',
    unit: 'us_shoe_m',
    regex: /\b(?:US|USA)\s*(?:Men(?:'s)?|M)?\s*(?:Size\s*)?(\d+(?:\.\d+)?)\b/gi,
  },
  {
    kind: 'apparel',
    unit: 'us_dress',
    regex: /\b(?:US|USA)\s*(?:Size\s*)?(\d+)\b/gi,
  },
]

const VOLUME_CONTEXT =
  /\b(?:fl\.?|fluid|vol(?:ume)?|liquid|beverage|drink|pour|ml|mL|liter|litre|net\s*vol)\b/i
const WEIGHT_CONTEXT =
  /\b(?:net\s*wt|weight|wt\.?|solid|meat|produce|nutrition|serving|baking)\b/i

/**
 * Industry mode (Q2): baking / grocery → weight oz; beverage → fl oz; apparel/tools lock pools.
 */
export function resolveOzUnit(rawUnit, textContext, industryMode) {
  if (rawUnit === 'fl_oz') return 'fl_oz'
  if (rawUnit !== 'oz') return rawUnit
  const mode = industryMode || 'auto'
  if (mode === 'beverage' || mode === 'liquid' || mode === 'cosmetic') return 'fl_oz'
  if (
    mode === 'baking' ||
    mode === 'food' ||
    mode === 'grocery' ||
    mode === 'nutrition' ||
    mode === 'tools' ||
    mode === 'auto_repair'
  ) {
    return 'oz'
  }
  const ctx = textContext || ''
  if (VOLUME_CONTEXT.test(ctx) && !WEIGHT_CONTEXT.test(ctx)) return 'fl_oz'
  return 'oz'
}

function overlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd
}

export function detectUnits(text) {
  if (!text || !String(text).trim()) return []
  const hits = []
  for (const rule of DETECTION_RULES) {
    const re = new RegExp(rule.regex.source, rule.regex.flags)
    let match
    while ((match = re.exec(text)) !== null) {
      const value = parseNumber(match[1])
      if (value === null) continue
      const start = match.index
      const end = start + match[0].length
      if (hits.some((h) => overlap(h.start, h.end, start, end))) continue
      hits.push({
        start,
        end,
        raw: match[0].trim(),
        value,
        unit: rule.unit,
        kind: rule.kind,
      })
    }
  }
  hits.sort((a, b) => a.start - b.start)
  return hits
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
    dateKey: utcDateKey(),
    fetchedAt: Date.now(),
    base: payload.base_code || payload.base || 'USD',
    rates: payload.rates || {},
  }
  localStorage.setItem(FX_CACHE_KEY, JSON.stringify(entry))
  return entry
}

export function getCachedRate(targetCurrency, cache = null) {
  const entry = cache || (typeof localStorage !== 'undefined' ? readFxCache() : null)
  if (!entry || !entry.rates) return null
  if (targetCurrency === 'USD' || targetCurrency === entry.base) return 1
  const rate = entry.rates[targetCurrency]
  return Number.isFinite(rate) ? rate : null
}

export async function fetchFxRates({ force = false } = {}) {
  const cached = typeof localStorage !== 'undefined' ? readFxCache() : null
  if (!force && cached && cached.dateKey === utcDateKey() && cached.rates) {
    return { ...cached, source: 'cache', stale: false }
  }

  const urls = [
    'https://open.er-api.com/v6/latest/USD',
    'https://open.er-api.com/v6/latest/USD',
  ]
  let lastError
  for (const url of urls) {
    try {
      const res = await fetch(url, { cache: 'no-store' })
      if (!res.ok) throw new Error(`FX HTTP ${res.status}`)
      const data = await res.json()
      if (!data?.rates) throw new Error('FX payload missing rates')
      if (typeof localStorage !== 'undefined') {
        const entry = writeFxCache(data)
        return { ...entry, source: 'network', stale: false }
      }
      return {
        dateKey: utcDateKey(),
        fetchedAt: Date.now(),
        base: data.base_code || 'USD',
        rates: data.rates,
        source: 'network',
        stale: false,
      }
    } catch (err) {
      lastError = err
    }
  }
  if (cached?.rates) {
    return { ...cached, source: 'cache', stale: true, error: String(lastError) }
  }
  throw lastError || new Error('FX unavailable')
}

/**
 * US men's shoe ≈ EU: rough MVP mapping (Q3 suggestion).
 */
export function convertUsShoeMen(usSize) {
  const eu = Math.round(usSize + 33)
  return { eu, label: `EU ${eu}` }
}

export function convertUsDress(usSize) {
  // Rough US women's dress → CN size band
  const cn = usSize + 16
  return { cn, label: `CN ${cn}` }
}

/**
 * Q7 getConversionResult(rawValue, unitType, currentPrice)
 * Reads currencyConfig from DOM when available; accepts overrides via 4th arg options.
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

  if (unit === 'us_shoe_m') {
    const shoe = convertUsShoeMen(rawValue)
    return shoe.label
  }
  if (unit === 'us_dress') {
    const dress = convertUsDress(rawValue)
    return dress.label
  }

  const metricValue = convertUnit(rawValue, unit)
  let resultText = `${metricValue.toFixed(2)} ${metricValue.unit}`

  if (targetCurrency !== 'OFF' && currentPrice != null && currentPrice !== '') {
    const exchangeRate =
      options.exchangeRate != null
        ? options.exchangeRate
        : getCachedRate(targetCurrency, options.fxCache || null)
    if (exchangeRate != null) {
      const localPrice = Number(currentPrice) * exchangeRate
      if (unit === 'lb' || unitType === 'lb') {
        // Spec: pricePerJin = (currentPrice / 0.4536) * exchangeRate / 2
        const pricePerJin = (Number(currentPrice) / LB_KG_PRICE) * exchangeRate / 2
        resultText += ` / ${getCurrencySymbol(targetCurrency)}${pricePerJin.toFixed(1)}/斤`
      } else {
        resultText += ` / ${getCurrencySymbol(targetCurrency)}${localPrice.toFixed(2)}`
      }
    }
  }

  return resultText
}

/**
 * Enrich a detection hit into overlay payload.
 */
export function enrichHit(hit, options = {}) {
  const text = options.text || ''
  const window = text.slice(Math.max(0, (hit.start || 0) - 48), (hit.end || 0) + 48)
  const industryMode = options.industryMode || 'auto'

  if (hit.kind === 'price_per_weight' || hit.kind === 'price_per_volume') {
    const unitType = hit.unit
    const currentPrice = hit.value
    // For $X/lb the "rawValue" for unit conversion is not the price — show price/斤 path.
    // Use 1 lb as weight reference for label; price drives currency branch.
    const label = getConversionResult(1, unitType === 'gal' ? 'gal' : 'lb', currentPrice, {
      ...options,
      textContext: window,
      industryMode,
    })
    // When unit is oz price-per-weight, still use price formula with oz→jin via lb path by converting
    let resultText = label
    if (hit.unit === 'oz' && options.targetCurrency && options.targetCurrency !== 'OFF') {
      const rate =
        options.exchangeRate != null
          ? options.exchangeRate
          : getCachedRate(options.targetCurrency, options.fxCache || null)
      if (rate != null) {
        const pricePerOzUsd = hit.value
        const pricePerJinUsd = (pricePerOzUsd / OZ_G) * 500
        const pricePerJin = pricePerJinUsd * rate
        resultText = `${(OZ_G).toFixed(2)} g/oz / ${getCurrencySymbol(options.targetCurrency)}${pricePerJin.toFixed(1)}/斤`
      }
    }
    return {
      ...hit,
      unitResolved: hit.unit,
      label: resultText,
      metricLabel: resultText,
    }
  }

  if (hit.kind === 'currency') {
    const targetCurrency = options.targetCurrency || 'OFF'
    if (targetCurrency === 'OFF') {
      return { ...hit, label: `$${formatNumber(hit.value)}`, metricLabel: `$${formatNumber(hit.value)}` }
    }
    const rate =
      options.exchangeRate != null
        ? options.exchangeRate
        : getCachedRate(targetCurrency, options.fxCache || null)
    if (rate == null) {
      return { ...hit, label: `$${formatNumber(hit.value)}`, metricLabel: `$${formatNumber(hit.value)}` }
    }
    const local = hit.value * rate
    const label = `${getCurrencySymbol(targetCurrency)}${local.toFixed(2)}`
    return { ...hit, label, metricLabel: label }
  }

  if (hit.kind === 'apparel') {
    const label = getConversionResult(hit.value, hit.unit, null, options)
    return { ...hit, label, metricLabel: label }
  }

  const unitResolved = resolveOzUnit(hit.unit, window, industryMode)
  // Nearby standalone $ price for non-price-per-weight hits
  let currentPrice = options.currentPrice
  if (currentPrice == null) {
    const priceMatch = window.match(/(?:USD\s*|US\$\s*|\$\s*)(\d+(?:\.\d+)?)/i)
    if (priceMatch) currentPrice = parseNumber(priceMatch[1])
  }
  const label = getConversionResult(hit.value, unitResolved, currentPrice, {
    ...options,
    textContext: window,
    industryMode,
  })
  return {
    ...hit,
    unitResolved,
    label,
    metricLabel: label,
  }
}

export function analyzeText(text, options = {}) {
  const hits = detectUnits(text)
  return hits
    .filter((h) => h.kind !== 'currency' || options.includeCurrencyHits)
    .map((hit) => enrichHit(hit, { ...options, text }))
}

if (typeof window !== 'undefined') {
  window.CAMetricEngine = {
    convertUnit,
    detectUnits,
    resolveOzUnit,
    getConversionResult,
    getCachedRate,
    getCurrencySymbol,
    fetchFxRates,
    readFxCache,
    writeFxCache,
    utcDateKey,
    enrichHit,
    analyzeText,
    formatNumber,
    parseNumber,
    DETECTION_RULES,
    LB_KG,
    OZ_G,
    FL_OZ_ML,
    GAL_L,
    MI_KM,
    LB_KG_PRICE,
  }
}
