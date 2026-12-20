/**
 * Vision-recognition items → deterministic local conversion (v2).
 * The vision model only reads values/units/boxes; every conversion below
 * is done by js/engine.js (no arithmetic in the model).
 * Pure: no DOM / network.
 */

import { analyzeText } from './engine.js'

export const RECOGNIZE_COUNTRIES = ['US', 'CA', 'UK', 'OTHER']
export const RECOGNIZE_CURRENCIES = ['USD', 'CAD', 'GBP']
export const RECOGNIZE_MAX_EDGE = 1280

/** Imperial units + price-per-unit types understood by js/engine.js, plus a fallback. */
export const RECOGNIZE_UNITS = [
  'lb',
  'oz',
  'fl_oz',
  'gal',
  'cup',
  'tbsp',
  'tsp',
  'pint',
  'quart',
  'stone',
  'short_ton',
  'long_ton',
  'sq_ft',
  'acre',
  'psi',
  'mpg',
  'hp',
  'knot',
  'fahrenheit',
  'mi',
  'yd',
  'ft',
  'in',
  'mph',
  'speed_limit',
  'gas_mark',
  'price',
  'price_per_lb',
  'price_per_oz',
  'price_per_gal',
  'price_per_pint',
  'price_per_quart',
  'price_per_fl_oz',
  'price_per_sq_ft',
  'other',
]

const UNIT_TOKEN = {
  lb: 'lb',
  oz: 'oz',
  fl_oz: 'fl oz',
  gal: 'gal',
  cup: 'cups',
  tbsp: 'tbsp',
  tsp: 'tsp',
  pint: 'pint',
  quart: 'quart',
  stone: 'stone',
  short_ton: 'tons',
  long_ton: 'long tons',
  sq_ft: 'sq ft',
  acre: 'acres',
  psi: 'psi',
  mpg: 'mpg',
  hp: 'hp',
  knot: 'kn',
  fahrenheit: '°F',
  mi: 'mi',
  yd: 'yd',
  ft: 'ft',
  in: 'in',
  mph: 'mph',
}

const PRICE_PER_TOKEN = {
  price_per_lb: 'lb',
  price_per_oz: 'oz',
  price_per_gal: 'gal',
  price_per_pint: 'pint',
  price_per_quart: 'quart',
  price_per_fl_oz: 'fl oz',
  price_per_sq_ft: 'sq ft',
}

const CURRENCY_PREFIX = { USD: '$', CAD: 'CA$', GBP: '£' }

/**
 * Prefix the engine can parse for a source currency.
 * USD/CAD/GBP keep the historical symbols so US/CA/UK output is unchanged.
 * Other codes use a trailing-space ISO prefix (`AUD `) that currency rules already match.
 */
export function engineCurrencyPrefix(code) {
  const c = String(code || '').toUpperCase()
  if (CURRENCY_PREFIX[c]) return CURRENCY_PREFIX[c]
  if (/^[A-Z]{3}$/.test(c) && c !== 'OFF') return `${c} `
  return null
}

/**
 * Source currency to apply when a vision price has no USD/CAD/GBP tag.
 * Manual picker wins; else US/CA/UK auto / lock (including OTHER geo default).
 * Ignores the USD placeholder appEngineOptions uses when source FX is OFF.
 */
export function resolveRecognizeSourceCurrency(options = {}) {
  const manual = String(options.manualSourceCurrency || options.sourceCurrencyConfig || 'OFF').toUpperCase()
  if (/^[A-Z]{3}$/.test(manual) && manual !== 'OFF') return manual
  const src = String(options.sourceCurrency || '').toUpperCase()
  if (!/^[A-Z]{3}$/.test(src) || src === 'OFF') return null
  if (options.autoCurrencyRegion === true || options.lockSourceCurrency === true) return src
  return null
}

export function normalizeCountry(country) {
  const c = String(country || '').toUpperCase()
  if (c === 'GB') return 'UK'
  return RECOGNIZE_COUNTRIES.includes(c) ? c : 'OTHER'
}

function clampBox(box) {
  if (!Array.isArray(box) || box.length !== 4) return null
  const nums = box.map((n) => Number(n))
  if (nums.some((n) => !Number.isFinite(n))) return null
  const [a, b, c, d] = nums.map((n) => Math.min(1000, Math.max(0, n)))
  const ymin = Math.min(a, c)
  const ymax = Math.max(a, c)
  const xmin = Math.min(b, d)
  const xmax = Math.max(b, d)
  if (ymax - ymin < 1 || xmax - xmin < 1) return null
  return [ymin, xmin, ymax, xmax]
}

/**
 * Validate / clean raw model output. Drops malformed items; never throws.
 * @returns {{raw_text:string,value:number,unit:string,unit_implied:boolean,currency:string|null,box_2d:number[]}[]}
 */
export function sanitizeItems(items) {
  if (!Array.isArray(items)) return []
  const out = []
  for (const it of items) {
    if (!it || typeof it !== 'object') continue
    const value = Number(it.value)
    if (!Number.isFinite(value)) continue
    const unit = RECOGNIZE_UNITS.includes(it.unit) ? it.unit : 'other'
    const box = clampBox(it.box_2d)
    if (!box) continue
    const currency = RECOGNIZE_CURRENCIES.includes(it.currency) ? it.currency : null
    out.push({
      raw_text: String(it.raw_text ?? '').slice(0, 120),
      value,
      unit,
      unit_implied: it.unit_implied === true,
      currency,
      box_2d: box,
    })
  }
  return out
}

function fmtValue(value, { price = false } = {}) {
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  if (price) {
    const s = n.toFixed(3)
    return s.endsWith('0') ? n.toFixed(2) : s
  }
  return String(Number(n.toFixed(4)))
}

/**
 * Canonical text fed to the deterministic engine for one recognized item.
 * Returns null when the item must not be converted (OTHER-region rule, metric, unknown).
 * When a price has no USD/CAD/GBP tag, fall back to `sourceCurrency` so OTHER
 * regions (AUD, JPY, EUR, …) still convert after the user picks a source.
 */
export function itemToEngineText(item, country = 'OTHER', sourceCurrency = null) {
  const region = normalizeCountry(country)
  const unit = item?.unit
  if (!unit || unit === 'other') return null
  const implied = item.unit_implied === true
  const inUsCaUk = region !== 'OTHER'
  // Outside US/CA/UK only explicit imperial unit symbols convert.
  if (!inUsCaUk && implied && unit !== 'price') return null

  if (unit === 'price') {
    const prefix = CURRENCY_PREFIX[item.currency] || engineCurrencyPrefix(sourceCurrency)
    if (!prefix) return null
    return `${prefix}${fmtValue(item.value, { price: true })}`
  }

  if (PRICE_PER_TOKEN[unit]) {
    const prefix =
      CURRENCY_PREFIX[item.currency] ||
      engineCurrencyPrefix(sourceCurrency) ||
      (region === 'UK' ? '£' : inUsCaUk ? '$' : null)
    if (!prefix) return null
    return `${prefix}${fmtValue(item.value, { price: true })}/${PRICE_PER_TOKEN[unit]}`
  }

  const v = fmtValue(item.value)
  if (v == null) return null
  if (unit === 'speed_limit') {
    return implied ? `SPEED LIMIT ${v}` : `SPEED LIMIT ${v} mph`
  }
  if (unit === 'gas_mark') return `Gas mark ${v}`
  const token = UNIT_TOKEN[unit]
  if (!token) return null
  return unit === 'fahrenheit' ? `${v}${token}` : `${v} ${token}`
}

/**
 * Convert recognized items with the deterministic engine.
 * @param {object[]} items sanitized items
 * @param {{ country: string, engineOptions: (text:string)=>object }} ctx
 * @returns {{ item:object, text:string, hit:object, label:string }[]}
 */
export function convertRecognizedItems(items, { country = 'OTHER', engineOptions } = {}) {
  const out = []
  const sampleOpts = typeof engineOptions === 'function' ? engineOptions('') : engineOptions || {}
  const sourceCurrency = resolveRecognizeSourceCurrency(sampleOpts)
  for (const item of items || []) {
    const text = itemToEngineText(item, country, sourceCurrency)
    if (!text) continue
    const opts = typeof engineOptions === 'function' ? engineOptions(text) : {}
    const hits = analyzeText(text, opts)
    const hit = hits.find((h) => h && (h.label || h.metricLabel))
    if (!hit) continue
    out.push({ item, text, hit, label: String(hit.label || hit.metricLabel) })
  }
  return out
}

/** Map a 0..1000 [ymin,xmin,ymax,xmax] box to pixel rect on an image of w×h. */
export function box2dToRect(box, width, height) {
  const [ymin, xmin, ymax, xmax] = box
  return {
    x: (xmin / 1000) * width,
    y: (ymin / 1000) * height,
    w: ((xmax - xmin) / 1000) * width,
    h: ((ymax - ymin) / 1000) * height,
  }
}

/** Scale (w,h) so the long edge ≤ maxEdge (never upscales). */
export function fitLongEdge(width, height, maxEdge = RECOGNIZE_MAX_EDGE) {
  const long = Math.max(width, height)
  if (!(long > maxEdge)) return { width, height }
  const s = maxEdge / long
  return { width: Math.max(1, Math.round(width * s)), height: Math.max(1, Math.round(height * s)) }
}

/** Mean absolute luma difference (0..255) between two same-length RGBA/gray buffers. */
export function frameDifference(a, b) {
  if (!a || !b || a.length !== b.length || !a.length) return Infinity
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i])
  return sum / a.length
}

/**
 * Steady-aim detector: call push(diff) per sampled frame; returns true once
 * `holdFrames` consecutive diffs are below `threshold`. With requireMotion the
 * detector stays disarmed until it has seen a diff well above the threshold
 * (the user moving the camera), so a static empty scene never auto-fires.
 */
export function createStabilityDetector({
  threshold = 3,
  holdFrames = 6,
  requireMotion = false,
  motionThreshold = threshold * 3,
} = {}) {
  let steady = 0
  let armed = !requireMotion
  return {
    push(diff) {
      if (Number.isFinite(diff) && diff >= motionThreshold) armed = true
      if (Number.isFinite(diff) && diff < threshold) steady += 1
      else steady = 0
      return armed && steady >= holdFrames
    },
    reset() {
      steady = 0
      armed = !requireMotion
    },
    get steadyFrames() {
      return steady
    },
    get armed() {
      return armed
    },
  }
}
