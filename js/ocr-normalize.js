/**
 * Round 14–15: OCR post-process — unit confusions, confidence filter, sanity reject.
 * Prefer dropping garbage over silent wrong conversions.
 */

const UNICODE_FRAC_CLASS = '\\u00bc-\\u00be\\u2150-\\u215e'

/** Chars needed for grocery / road / recipe OCR (R14 #A1). Shared with ocr-worker. */
export const OCR_CHAR_WHITELIST =
  '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ' +
  "$£€¢°./\\-#'\"%() ,:" +
  '½¼¾⅓⅔⅛⅜⅝⅞–—×′″…' +
  '+='

/** Common Tesseract confusions on imperial grocery / road text. */
export function normalizeOcrText(raw) {
  let s = String(raw || '')
  if (!s) return ''

  // Normalize height primes / smart quotes before unit passes
  s = s.replace(/[\u2018\u2019\u2032]/g, "'")
  s = s.replace(/[\u201C\u201D\u2033]/g, '"')

  // Ib / Ibs / 1b → lb (weight). Do not let \\s* swallow newlines between tokens.
  s = s.replace(/\b(\d+(?:[.,]\d+)?)[ \t]*[I1l][ \t]*[bB]s?\b/g, '$1 lb')
  s = s.replace(/\/[ \t]*[I1][ \t]*bs?\b/gi, '/lb')
  s = s.replace(/\b[I1][ \t]*bs?[ \t]*\//gi, 'lb/')
  s = s.replace(/\b(\d+(?:[.,]\d+)?)[ \t]*[I1]bs?\b/gi, '$1 lb')

  // OZ / Ozs OCR → oz (weight); leave fl oz alone
  s = s.replace(/\b(\d+(?:[.,]\d+)?)[ \t]*OZs?\b/g, '$1 oz')
  s = s.replace(/\b(\d+(?:[.,]\d+)?)[ \t]*Oz\b/g, '$1 oz')

  // Trailing price cents often OCR as plain "c" — never capital C (Celsius)
  s = s.replace(/\b(\d+(?:[.,]\d+)?)\s*c(?=\s*(?:\/|\bper\b|\s*$|\n))/g, '$1¢')
  s = s.replace(/\b(\d+(?:[.,]\d+)?)c\/(?=lbs?|lb\b|kg\b)/g, '$1¢/')

  // Drop standalone × / x before distance — never eat the "x" inside Max/next
  s = s.replace(/(?<![A-Za-z])[×xX][ \t]+(?=\d+(?:[.,]\d+)?[ \t]*(?:mi|miles?|mph)\b)/g, '')
  s = s.replace(/×[ \t]*(?=\d)/g, '')

  // mi ↔ ml: only flip obvious volume / distance mistakes
  s = s.replace(
    /\b(\d+(?:[.,]\d+)?)\s*ml\b(?=[^\n]{0,24}\b(?:exit|junction|ahead|mile|miles|road|hwy|highway)\b)/gi,
    '$1 mi',
  )
  s = s.replace(
    /\b(\d+(?:[.,]\d+)?)\s*mi\b(?=[^\n]{0,24}\b(?:dose|syringe|dropper|spoon|medicine|bottle|vial)\b)/gi,
    '$1 ml',
  )

  // Collapse odd OCR spaces inside mixed fractions: 1 ½ → 1½ (engine accepts both)
  s = s.replace(new RegExp(`(\\d)\\s+([${UNICODE_FRAC_CLASS}])`, 'g'), '$1$2')

  return s
}

/** True when OCR text still looks like a unit / price / limit (keep despite low conf). */
export function looksLikeMeasurement(raw) {
  const s = normalizeOcrText(raw)
  if (!/\d/.test(s)) return false
  return /(?:lbs?|kg|g\b|mph|miles?|oz|fl\.?\s*oz|\$|£|€|¢|p\b|limit|max(?:imum)?|speed|cups?|tsps?|tbsps?|ins?|ft|mi\b|ml\b|metres?|meters?|[½¼¾]|\/\s*(?:lb|kg|L))\b/i.test(
    s,
  )
}

/**
 * Rebuild OCR text from word boxes, dropping low-confidence tokens.
 * Returns { text, boxes, rejected } — empty text when mean confidence is hopeless
 * AND the reading does not look like a measurement (R14/R15: no silent wrongs).
 */
export function filterOcrWords(words = [], options = {}) {
  const minWord = options.minWordConfidence ?? 42
  const minMean = options.minMeanConfidence ?? 48
  const kept = []
  let confSum = 0
  let confN = 0
  for (const w of words) {
    const t = String(w?.text || '').trim()
    if (!t) continue
    const c = Number(w.confidence)
    if (Number.isFinite(c)) {
      confN++
      confSum += c
      if (c < minWord && t.length <= 2 && !/[£$€¢%°\d'"]/.test(t)) continue
      if (c < minWord * 0.55 && !/\d/.test(t)) continue
    }
    kept.push(w)
  }
  const mean = confN ? confSum / confN : null
  const text = normalizeOcrText(
    kept
      .map((w) => String(w.text || '').trim())
      .filter(Boolean)
      .join(' '),
  )
  if (mean != null && mean < minMean && kept.length <= 2 && !looksLikeMeasurement(text)) {
    return { text: '', boxes: [], rejected: true, meanConfidence: mean, uncertain: true }
  }
  return {
    text,
    boxes: kept,
    rejected: false,
    uncertain: false,
    meanConfidence: mean,
  }
}

/**
 * R15: reject silent-wrong readings (EU-thousands lookalikes, absurd inches, × mi junk).
 * Returns { reject:boolean, reason?:string }.
 */
export function ocrSanityCheck(text, hit = null) {
  const rawText = String(text || '')
  const raw = String(hit?.raw || rawText)
  const unit = String(hit?.unit || '')
  const value = Number(hit?.value)

  // Ambiguous single-dot triple decimal: 2.500 lb (EU thousands vs 2.5) — reject.
  // Real EU thousands with multiple dots (2.500.000 oz) must still parse.
  if (
    /\b\d{1,3}\.\d{3}\s*(?:lbs?|pounds?|kg|ozs?|ounces?)\b/i.test(raw) &&
    !/\d{1,3}(?:\.\d{3}){2,}/.test(raw)
  ) {
    return { reject: true, reason: 'eu_thousands_lookalike', uncertain: true }
  }

  // Absurd bare inches (shelf tags rarely > 100"); keep height_ft_in / clearance
  if (
    (unit === 'in' || /"$/.test(raw.trim())) &&
    Number.isFinite(value) &&
    value >= 100 &&
    hit?.unit !== 'height_in' &&
    !/\d+['\u2019\u2032]/.test(rawText)
  ) {
    return { reject: true, reason: 'absurd_inches', uncertain: true }
  }

  // Multiplication glyph left glued to distance
  if (/[×xX]\s*\d+(?:[.,]\d+)?\s*(?:mi|miles?|mph)\b/i.test(raw) || /[×xX]\s*\d/.test(raw)) {
    if (/[×]/.test(raw) || /\bx\s+\d/i.test(raw)) {
      return { reject: true, reason: 'times_distance', uncertain: true }
    }
  }

  // Fractions / primes must not become wild integers (½ → 12 style)
  if (hit && /[½¼¾⅓⅔⅛′″]/.test(raw) && Number.isFinite(value) && value >= 50 && unit !== 'speed_limit') {
    return { reject: true, reason: 'fraction_misread', uncertain: true }
  }

  return { reject: false }
}

/**
 * Upscale + contrast stretch a canvas for a second OCR pass (offline, no paid models).
 * Returns a new canvas; original untouched.
 */
export function preprocessOcrCanvas(source) {
  const srcW = source.width || 1
  const srcH = source.height || 1
  const scale = srcW < 480 ? 2.5 : srcW < 800 ? 1.75 : 1.25
  const w = Math.max(1, Math.round(srcW * scale))
  const h = Math.max(1, Math.round(srcH * scale))
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const ctx = out.getContext('2d', { willReadFrequently: true })
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(source, 0, 0, w, h)
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  // Contrast + mild threshold toward black text on white
  let min = 255
  let max = 0
  for (let i = 0; i < d.length; i += 4) {
    const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    if (y < min) min = y
    if (y > max) max = y
  }
  const span = Math.max(1, max - min)
  for (let i = 0; i < d.length; i += 4) {
    let y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    y = ((y - min) / span) * 255
    // Soft binarize
    const v = y > 170 ? 255 : y < 110 ? 0 : y
    d[i] = d[i + 1] = d[i + 2] = v
  }
  ctx.putImageData(img, 0, 0)
  return out
}

if (typeof window !== 'undefined') {
  window.CAMetricOcrNormalize = {
    normalizeOcrText,
    filterOcrWords,
    ocrSanityCheck,
    preprocessOcrCanvas,
    looksLikeMeasurement,
    OCR_CHAR_WHITELIST,
  }
}
