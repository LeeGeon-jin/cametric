/**
 * Round 14: OCR post-process — unit confusions + conservative cleanup.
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

  // Ib / 1b / l b → lb (weight); keep real "ml" / "mi" for later context pass
  s = s.replace(/\b(\d+(?:[.,]\d+)?)\s*[I1l]\s*[bB]\b/g, '$1 lb')
  s = s.replace(/\/\s*[I1]\s*b\b/gi, '/lb')
  s = s.replace(/\b[I1]\s*b\s*\/\b/gi, 'lb/')
  s = s.replace(/\b(\d+(?:[.,]\d+)?)\s*[I1]b\b/g, '$1 lb')
  s = s.replace(/\/\s*[I1]b\b/gi, '/lb')

  // Trailing price cents often OCR as plain "c" — never capital C (Celsius)
  s = s.replace(/\b(\d+(?:[.,]\d+)?)\s*c(?=\s*(?:\/|\bper\b|\s*$|\n))/g, '$1¢')
  s = s.replace(/\b(\d+(?:[.,]\d+)?)c\/(?=lbs?|lb\b|kg\b)/g, '$1¢/')

  // mi ↔ ml: only flip obvious volume / distance mistakes
  // "5 ml" misread as "5 mi" when next to dose/spoon/bottle words → leave to engine;
  // "5 mi" misread as "5 ml" next to road/exit → restore mi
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
 * AND the reading does not look like a measurement (R14: no silent wrongs).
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
      if (c < minWord && t.length <= 2 && !/[£$€¢%°\d]/.test(t)) continue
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
    // Too uncertain — prefer silence over a wrong bubble
    return { text: '', boxes: [], rejected: true, meanConfidence: mean }
  }
  return {
    text,
    boxes: kept,
    rejected: false,
    meanConfidence: mean,
  }
}

if (typeof window !== 'undefined') {
  window.CAMetricOcrNormalize = { normalizeOcrText, filterOcrWords }
}
