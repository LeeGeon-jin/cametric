/**
 * CAMetric conversion + detection engine (PROMPT_SPEC / Q6–Q7 + fix-11).
 */

export const LB_KG = 0.45359237
export const OZ_G = 28.349523125
export const FL_OZ_ML = 29.5735295625
export const GAL_L_US = 3.785411784
export const GAL_L_UK = 4.54609
/** @deprecated alias of US gallon; prefer gallonLitres(src) */
export const GAL_L = GAL_L_US
export const MI_KM = 1.609344
export const IN_M = 0.0254
export const FT_M = 0.3048
export const YD_M = 0.9144
export const CUP_L = 0.2365882365
export const TBSP_L = 0.01478676478125
export const TSP_L = 0.00492892159375
export const PINT_L = 0.473176473
export const QUART_L = 0.946352946

const FX_CACHE_KEY = 'cametric.fx.usd.v1'
export const FX_API_URL = 'https://open.er-api.com/v6/latest/USD'

export const CURRENCY_SYMBOLS = {
  OFF: '',
  CNY: '￥',
  JPY: '¥',
  EUR: '€',
  TWD: '$',
  USD: '$',
  GBP: '£',
}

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

export function sourceCurrency(srcConfig) {
  return srcConfig === 'UK' ? 'GBP' : 'USD'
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
  const c = String(srcConfigOrCode || 'US').toUpperCase()
  if (c === 'UK' || c === 'GBP' || c === 'IMP') return GAL_L_UK
  return GAL_L_US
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
      const ml = value * FL_OZ_ML
      if (Math.abs(ml) >= 1000) return make(ml / 1000, 'L', { category: 'volume', ml })
      return make(ml, 'ml', { category: 'volume', ml })
    }
    case 'gal':
    case 'gallon':
    case 'gallons': {
      const factor = options.gallonLitres != null ? options.gallonLitres : GAL_L_US
      const L = value * factor
      return make(L, 'L', { category: 'volume', liters: L, gallonLitres: factor })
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
    case 'inches':
    case 'height_in': {
      const m = value * IN_M
      if (Math.abs(m) >= 0.5) return make(m, 'm', { category: 'length' })
      if (Math.abs(m) >= 0.01) return make(m * 100, 'cm', { category: 'length' })
      return make(m * 1000, 'mm', { category: 'length' })
    }
    default:
      return make(value, unit || '?', { category: 'unknown' })
  }
}

const MONEY_PREFIX =
  '(?:(?:USD|US\\$|GBP)\\s*|[£$]\\s*)'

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
  // Price per weight / volume — USD + GBP
  {
    kind: 'price_per_weight',
    unit: 'lb',
    sourceHint: 'USD',
    regex:
      /(?:(?:USD|US\$)\s*|\$\s*)(\d+(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:lbs?\.?|pounds?)\b/gi,
  },
  {
    kind: 'price_per_weight',
    unit: 'lb',
    sourceHint: 'GBP',
    regex:
      /(?:GBP\s*|£\s*)(\d+(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:lbs?\.?|pounds?)\b/gi,
  },
  {
    kind: 'price_per_weight',
    unit: 'oz',
    sourceHint: 'USD',
    regex:
      /(?:(?:USD|US\$)\s*|\$\s*)(\d+(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:ozs?\.?|ounces?)\b/gi,
  },
  {
    kind: 'price_per_volume',
    unit: 'gal',
    sourceHint: 'USD',
    regex:
      /(?:(?:USD|US\$)\s*|\$\s*)(\d+(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:gals?\.?|gallons?)\b/gi,
  },
  {
    kind: 'price_per_volume',
    unit: 'gal',
    sourceHint: 'GBP',
    regex:
      /(?:GBP\s*|£\s*)(\d+(?:\.\d+)?)\s*(?:\/|\bper\b)\s*(?:gals?\.?|gallons?)\b/gi,
  },
  {
    kind: 'currency',
    unit: 'GBP',
    sourceHint: 'GBP',
    regex: /(?:GBP\s*|£\s*)(\d+(?:\.\d+)?)\b/gi,
  },
  {
    kind: 'currency',
    unit: 'USD',
    sourceHint: 'USD',
    regex: /(?:(?:USD|US\$)\s*|\$\s*)(\d+(?:\.\d+)?)\b/gi,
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
  // Q3: bare "US 8" → shoe EU/CN 39 (women's table), not clothing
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
  /\b(?:fl\.?|fluid|vol(?:ume)?|liquid|beverage|drink|pour|ml|mL|liter|litre|net\s*vol)\b/i
const WEIGHT_CONTEXT =
  /\b(?:net\s*wt|weight|wt\.?|solid|meat|produce|nutrition|serving|baking)\b/i

/** Industry locks which detection kinds/units are kept (not only oz/fl oz). */
export const INDUSTRY_POOLS = {
  auto: null,
  baking: new Set([
    'oz', 'fl_oz', 'lb', 'cup', 'tbsp', 'tsp', 'pint', 'quart', 'gal', 'fahrenheit',
    'price_per_weight', 'price_per_volume', 'currency',
  ]),
  grocery: new Set([
    'oz', 'fl_oz', 'lb', 'gal', 'pint', 'quart',
    'price_per_weight', 'price_per_volume', 'currency',
  ]),
  beverage: new Set([
    'fl_oz', 'gal', 'oz', 'pint', 'quart', 'cup',
    'price_per_volume', 'currency',
  ]),
  apparel: new Set([
    'us_shoe', 'us_shoe_m', 'us_shoe_w', 'uk_shoe', 'us_dress', 'apparel',
  ]),
  auto_repair: new Set([
    'oz', 'ft', 'in', 'yd', 'mi', 'mph', 'fahrenheit', 'height_in',
  ]),
}

export function hitAllowedByIndustry(hit, industryMode) {
  const mode = industryMode || 'auto'
  const pool = INDUSTRY_POOLS[mode]
  if (!pool) return true
  if (pool.has(hit.kind)) return true
  if (pool.has(hit.unit)) return true
  if (hit.unit === 'height_in' && pool.has('height_in')) return true
  return false
}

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

export function detectUnits(text) {
  if (!text || !String(text).trim()) return []
  const hits = []
  for (const rule of DETECTION_RULES) {
    const re = new RegExp(rule.regex.source, rule.regex.flags)
    let match
    while ((match = re.exec(text)) !== null) {
      const start = match.index
      const end = start + match[0].length
      if (hits.some((h) => overlap(h.start, h.end, start, end))) continue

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

      const value = parseNumber(match[1])
      if (value === null) continue
      hits.push({
        start,
        end,
        raw: match[0].trim(),
        value,
        unit: rule.unit,
        kind: rule.kind,
        sourceHint: rule.sourceHint || null,
      })
    }
  }
  hits.sort((a, b) => a.start - b.start)
  return combineHeightHits(hits)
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

export async function fetchFxRates({ force = false } = {}) {
  const cached = typeof localStorage !== 'undefined' ? readFxCache() : null
  if (!force && cached && cached.dateKey === utcDateKey() && cached.rates) {
    return { ...cached, source: 'cache', stale: false }
  }

  // Single canonical URL (deduped — no duplicate er-api entries).
  const urls = [FX_API_URL]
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

/** $/lb or £/lb → currency per kg: price / 0.45359237 * rate */
export function pricePerKg(pricePerLb, exchangeRate = 1) {
  return (Number(pricePerLb) / LB_KG) * Number(exchangeRate || 1)
}

/** $/oz → currency per kg */
export function pricePerKgFromOz(pricePerOz, exchangeRate = 1) {
  const kgPerOz = OZ_G / 1000
  return (Number(pricePerOz) / kgPerOz) * Number(exchangeRate || 1)
}

export function pricePerLitre(currentPrice, exchangeRate, gallonFactor = GAL_L_US) {
  return (Number(currentPrice) / gallonFactor) * exchangeRate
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

  const galFactor =
    options.gallonLitres != null
      ? options.gallonLitres
      : gallonLitres(options.srcConfig || options.sourceCurrency || 'US')
  const metricValue = convertUnit(rawValue, unit === 'height_in' ? 'height_in' : unit, {
    gallonLitres: galFactor,
  })
  let resultText = `${metricValue.toFixed(2)} ${metricValue.unit}`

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
export function fxBaseFromHit(hit, fallbackSource = 'USD') {
  if (hit?.sourceHint === 'GBP' || hit?.sourceHint === 'USD') return hit.sourceHint
  if (hit?.unit === 'GBP' || hit?.unit === 'USD') return hit.unit
  const raw = String(hit?.raw || '')
  if (/£|GBP/i.test(raw)) return 'GBP'
  if (/\$|USD|US\$/i.test(raw)) return 'USD'
  return fallbackSource || 'USD'
}

function resolveHitRate(hit, options) {
  const targetCurrency = options.targetCurrency || 'OFF'
  if (targetCurrency === 'OFF') return null
  const src = fxBaseFromHit(hit, options.sourceCurrency || 'USD')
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
  const galFactor =
    options.gallonLitres != null
      ? options.gallonLitres
      : gallonLitres(options.srcConfig || options.sourceCurrency || 'US')

  if (hit.kind === 'price_per_weight') {
    const src = fxBaseFromHit(hit, options.sourceCurrency || 'USD')
    const rate = resolveHitRate(hit, options)
    if (hit.unit === 'lb') {
      if (targetCurrency === 'OFF' || rate == null) {
        const ppk = pricePerKg(hit.value, 1)
        const label = `${getCurrencySymbol(src)}${ppk.toFixed(2)}/kg`
        return { ...hit, unitResolved: 'lb', label, metricLabel: label }
      }
      const ppk = pricePerKg(hit.value, rate)
      const label = `${sym}${ppk.toFixed(2)}/kg`
      return { ...hit, unitResolved: 'lb', label, metricLabel: label }
    }
    if (hit.unit === 'oz') {
      if (targetCurrency === 'OFF' || rate == null) {
        const ppk = pricePerKgFromOz(hit.value, 1)
        const label = `${getCurrencySymbol(src)}${ppk.toFixed(2)}/kg`
        return { ...hit, unitResolved: 'oz', label, metricLabel: label }
      }
      const ppk = pricePerKgFromOz(hit.value, rate)
      const label = `${sym}${ppk.toFixed(2)}/kg`
      return { ...hit, unitResolved: 'oz', label, metricLabel: label }
    }
  }

  if (hit.kind === 'price_per_volume' && hit.unit === 'gal') {
    const rate = resolveHitRate(hit, options)
    if (targetCurrency === 'OFF' || rate == null) {
      const label = `${formatNumber(galFactor)} L/gal`
      return { ...hit, unitResolved: 'gal', label, metricLabel: label }
    }
    const ppl = pricePerLitre(hit.value, rate, galFactor)
    const label = `${sym}${ppl.toFixed(2)}/${litreLabel(strings)}`
    return { ...hit, unitResolved: 'gal', label, metricLabel: label }
  }

  // Only currency symbol/code amounts get FX — never mph/speed/etc.
  if (hit.kind === 'currency') {
    const regionSrc = options.sourceCurrency || 'USD'
    const src = fxBaseFromHit(hit, regionSrc)
    if (targetCurrency === 'OFF') {
      const label = `${getCurrencySymbol(src)}${formatNumber(hit.value)}`
      return { ...hit, label, metricLabel: label }
    }
    // Drop region exchangeRate when $ / £ overrides srcConfig FX base.
    const rateOpts =
      src === regionSrc
        ? { ...options, sourceCurrency: src }
        : { ...options, sourceCurrency: src, exchangeRate: undefined }
    const rate = resolveHitRate(hit, rateOpts)
    if (rate == null) {
      const label = `${getCurrencySymbol(src)}${formatNumber(hit.value)}`
      return { ...hit, label, metricLabel: label }
    }
    const local = hit.value * rate
    const label = `${sym}${local.toFixed(2)}`
    return { ...hit, label, metricLabel: label }
  }

  if (hit.kind === 'apparel') {
    const label = getConversionResult(hit.value, hit.unit, null, options)
    return { ...hit, label, metricLabel: label }
  }

  const unitResolved =
    hit.unit === 'height_in'
      ? 'height_in'
      : resolveOzUnit(hit.unit, window, industryMode)

  // "$3.99 5 lb" → weight alone; do NOT attach nearby standalone $ as unit price.
  // Only price_per_* patterns carry unit prices.
  const label = getConversionResult(hit.value, unitResolved, null, {
    ...options,
    textContext: window,
    industryMode,
    attachPrice: false,
    gallonLitres: galFactor,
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

export function analyzeText(text, options = {}) {
  const hits = detectUnits(text)
  const industryMode = options.industryMode || 'auto'
  return hits
    .filter((h) => h.kind !== 'currency' || options.includeCurrencyHits)
    .filter((h) => hitAllowedByIndustry(h, industryMode))
    .map((hit) => enrichHit(hit, { ...options, text }))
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
    combineHeightHits,
    pricePerKg,
    pricePerKgFromOz,
    pricePerLitre,
    convertUsShoeMen,
    convertUsShoeWomen,
    convertUsShoe,
    convertUkShoe,
    convertUsDress,
    gallonLitres,
    hitAllowedByIndustry,
    INDUSTRY_POOLS,
    synthesizeBoxesFromHits,
    fxBaseFromHit,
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
