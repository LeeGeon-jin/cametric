/**
 * Round 14–16: OCR post-process — unit confusions, confidence filter, sanity reject.
 * Prefer dropping garbage over silent wrong conversions.
 */

const UNICODE_FRAC_CLASS = '\\u00bc-\\u00be\\u2150-\\u215e'

/** Chars needed for grocery / road / recipe OCR (R14 #A1). Shared with ocr-worker. */
export const OCR_CHAR_WHITELIST =
  '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ' +
  "$£€¢°./\\-#'\"%() ,:" +
  '½¼¾⅓⅔⅛⅜⅝⅞–—×′″…℉' +
  '+='

/** English locales where `2.500 lb` is an ambiguous EU-thousands lookalike (R16). */
export function isEnglishOcrLocale(localeOrRegion = '') {
  const x = String(localeOrRegion || '').toLowerCase()
  // Empty / unknown → conservative English OCR (reject lookalike); de/fr keep 2.500
  if (!x) return true
  if (/^(de|fr|nl|es|it|pt|vi|id|pl|cs|sk|hu|ro|tr|da|sv|nb|nn|fi|hr|sl|lt|lv|et|bg)([-_]|$)/.test(x)) {
    return false
  }
  return /^(en|en-us|en-gb|en-ca|en-au|en-nz|us|uk|gb|au|nz)\b/.test(x)
}

/** Common Tesseract confusions on imperial grocery / road text. */
export function normalizeOcrText(raw) {
  let s = String(raw || '')
  if (!s) return ''

  // Normalize height primes / smart quotes before unit passes
  s = s.replace(/[\u2018\u2019\u2032]/g, "'")
  s = s.replace(/[\u201C\u201D\u2033]/g, '"')
  // Unicode DEGREE FAHRENHEIT → °F (R17)
  s = s.replace(/\u2109/g, '°F')

  // Ib / Ibs / 1b → lb (weight). Do not let \\s* swallow newlines between tokens.
  s = s.replace(/\b(\d+(?:[.,]\d+)?)[ \t]*[I1l][ \t]*[bB]s?\b/g, '$1 lb')
  s = s.replace(/\/[ \t]*[I1][ \t]*bs?\b/gi, '/lb')
  s = s.replace(/\b[I1][ \t]*bs?[ \t]*\//gi, 'lb/')
  s = s.replace(/\b(\d+(?:[.,]\d+)?)[ \t]*[I1]bs?\b/gi, '$1 lb')

  // OZ / Ozs OCR → oz (weight); leave fl oz alone
  s = s.replace(/\b(\d+(?:[.,]\d+)?)[ \t]*OZs?\b/g, '$1 oz')
  s = s.replace(/\b(\d+(?:[.,]\d+)?)[ \t]*Oz\b/g, '$1 oz')

  // R18/R19 C: Net wt / weight — OCR "454c" / "454 ¢g" / "454¢g" is grams, never cents
  s = s.replace(/\b(\d+(?:[.,]\d+)?)\s*¢\s*g\b/gi, '$1 g')
  s = s.replace(/\b(\d+(?:[.,]\d+)?)¢g\b/gi, '$1 g')
  s = s.replace(
    /\b((?:net|gross|drained)?\s*wts?\.?|weight|nett?)\b([^\n]{0,32}?)(\d+(?:[.,]\d+)?)[ \t]*c\b/gi,
    '$1$2$3 g',
  )
  s = s.replace(
    /\b((?:net|gross|drained)?\s*wts?\.?|weight|nett?)\b([^\n]{0,32}?)(\d+(?:[.,]\d+)?)\s*¢\s*g?\b/gi,
    '$1$2$3 g',
  )
  // Trailing price cents often OCR as plain "c" — never capital C (Celsius)
  // Skip when the line already has weight context (Net wt / g / kg / lb)
  s = s.replace(/\b(\d+(?:[.,]\d+)?)\s*c(?=\s*(?:\/|\bper\b|\s*$|\n))/g, (full, n, offset, whole) => {
    const win = String(whole).slice(Math.max(0, offset - 28), offset + full.length + 8)
    if (/\b(?:net|gross|wts?\.?|weight|grams?|kg\b|lbs?\b)\b/i.test(win)) return `${n} g`
    return `${n}¢`
  })
  s = s.replace(/\b(\d+(?:[.,]\d+)?)c\/(?=lbs?|lb\b|kg\b)/g, '$1¢/')

  // R19 B: OCR often appends a trailing comma on plate digits (`30,` / `20,`)
  s = s.replace(/\b(\d{1,3}),(?!\d)/g, '$1')

  // Spoon OCR typos (thsp / tbs / tbls → tbsp)
  s = s.replace(/\b(tbsps?|tablespoons?|thsps?|tbls?|tbs)\b/gi, (m) =>
    /^tbsps?$/i.test(m) || /^tablespoons?$/i.test(m) ? m : 'tbsp',
  )

  // Pack `6 × 330 ml` often loses × and misreads ml→mi → drop silent mile conversion
  s = s.replace(
    /\b(\d{1,2})\s*[×xX]?\s*(250|330|355|375|440|500|750)\s*mi\b/gi,
    '$1 × $2 ml',
  )

  // R20: keep lumber as one `N × M in` token (engine emits single `a × b cm` label)
  s = s.replace(
    /\b(\d+(?:\.\d+)?)\s*[xX]\s*(\d+(?:\.\d+)?)\s*(?:inches|inch|ins?\.?|["\u201D\u2033])\b/gi,
    '$1 × $2 in',
  )

  // Drop × / x ONLY before distance miles/mph — never eat pack `6 × 330 ml` or lumber dims
  // (R16/R19: previous broad strip backtracked into `330` as `33`+`0 ml` and destroyed packs)
  s = s.replace(/(?<![A-Za-z])[×xX][ \t]+(?=\d+(?:[.,]\d+)?[ \t]*(?:mi|miles?|mph)\b)/g, '')

  // mi ↔ ml: only flip obvious volume / distance mistakes
  // R16: never treat ×N ml / pack sizes as miles
  s = s.replace(
    /\b(\d+(?:[.,]\d+)?)\s*ml\b(?=[^\n]{0,24}\b(?:exit|junction|ahead|mile|miles|road|hwy|highway)\b)/gi,
    '$1 mi',
  )
  s = s.replace(
    /\b(\d+(?:[.,]\d+)?)\s*mi\b(?=[^\n]{0,24}\b(?:dose|syringe|dropper|spoon|medicine|bottle|vial)\b)/gi,
    '$1 ml',
  )
  // Guard: ×330ml / x330ml stay ml even if a road word appears far away
  s = s.replace(/(?:^|[^\w])[×xX]\s*(\d+(?:[.,]\d+)?)\s*mi\b/gi, (full, n) =>
    full.replace(/mi\b/i, 'ml'),
  )

  // R20 C: glued mixed-fraction OCR (`11/2 cups` / `21/2"`) → unicode half (engine parses `2½"`)
  s = s.replace(/\b([1-9])\s*1\s*\/\s*2\b/g, '$1½')
  s = s.replace(/\b([1-9])1\/2\b/g, '$1½')
  s = s.replace(/\b([1-9])-1\/2\b/g, '$1½')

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
  let minKept = Infinity
  for (const w of words) {
    const t = String(w?.text || '').trim()
    if (!t) continue
    const c = Number(w.confidence)
    if (Number.isFinite(c)) {
      confN++
      confSum += c
      if (c < minWord && t.length <= 2 && !/[£$€¢%°\d'"]/.test(t)) continue
      if (c < minWord * 0.55 && !/\d/.test(t)) continue
      if (c < minKept) minKept = c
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
    return {
      text: '',
      boxes: [],
      rejected: true,
      meanConfidence: mean,
      minWordConfidence: Number.isFinite(minKept) ? minKept : null,
      uncertain: true,
    }
  }
  return {
    text,
    boxes: kept,
    rejected: false,
    uncertain: false,
    meanConfidence: mean,
    minWordConfidence: Number.isFinite(minKept) ? minKept : null,
  }
}

/**
 * R15/R16: reject silent-wrong readings.
 * EU-thousands lookalike only in English locales; de/fr keep 2.500 → 2500.
 * Word confidence (when provided) can force uncertain reject of junk.
 * Returns { reject:boolean, reason?:string, uncertain?:boolean }.
 */
export function ocrSanityCheck(text, hit = null, options = {}) {
  const rawText = String(text || '')
  const raw = String(hit?.raw || rawText)
  const unit = String(hit?.unit || '')
  const value = Number(hit?.value)
  const locale =
    options.numberLocale || options.lang || options.locale || options.srcConfig || ''
  const wordConf =
    options.wordConfidence != null
      ? Number(options.wordConfidence)
      : options.minWordConfidence != null
        ? Number(options.minWordConfidence)
        : null
  const meanConf =
    options.meanConfidence != null ? Number(options.meanConfidence) : null

  // R16: very low word confidence on non-measurement junk → reject
  if (
    Number.isFinite(wordConf) &&
    wordConf < 28 &&
    !looksLikeMeasurement(raw) &&
    !looksLikeMeasurement(rawText)
  ) {
    return { reject: true, reason: 'low_word_confidence', uncertain: true }
  }
  if (
    Number.isFinite(meanConf) &&
    meanConf < 35 &&
    !looksLikeMeasurement(rawText) &&
    (!hit || !looksLikeMeasurement(raw))
  ) {
    return { reject: true, reason: 'low_mean_confidence', uncertain: true }
  }

  // Ambiguous single-dot triple decimal: 2.500 lb — reject ONLY in English locales (R16).
  // de/fr parse 2.500 as 2500 → 1134 kg; Real multi-dot EU (2.500.000 oz) still parses.
  if (
    isEnglishOcrLocale(locale) &&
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

  // Multiplication glyph glued to distance miles/mph only (R19: allow lumber `2 in × 4 in` / pack `6 × 330 ml`)
  if (/[×xX]\s*\d+(?:[.,]\d+)?\s*(?:mi|miles?|mph)\b/i.test(raw) && !/[×xX]\s*\d+(?:[.,]\d+)?\s*ml\b/i.test(raw)) {
    return { reject: true, reason: 'times_distance', uncertain: true }
  }

  // Pack-size OCR (`6 × 330 mi` / `6 330 mi`) must not become silent long-distance miles.
  // Require × or a real space between count and volume so FR `12 500 miles` (12500) and
  // glued `12500 miles` are NOT rejected (R20).
  if (
    (unit === 'mi' || unit === 'mile' || unit === 'miles') &&
    /\b(?:[1-9]|1[0-2])\s*[×xX]\s*(?:250|330|355|375|440|500|750)\s*(?:mi|miles?)\b|\b[1-9]\s+(?:250|330|355|375|440|500|750)\s*(?:mi|miles?)\b/i.test(
      rawText || raw,
    )
  ) {
    return { reject: true, reason: 'pack_ml_as_miles', uncertain: true }
  }

  // Fractions / primes must not become wild integers (½ → 12 / 2½" → 21" → 0.53 m)
  if (
    hit &&
    /[½¼¾⅓⅔⅛′″]/.test(raw) &&
    Number.isFinite(value) &&
    unit !== 'speed_limit'
  ) {
    if (value >= 50) return { reject: true, reason: 'fraction_misread', uncertain: true }
    // Inch fractions: 2½" is 2.5 — values ≥10" with a half glyph are OCR merges
    if (
      (unit === 'in' || unit === 'height_in' || /["\u201D\u2033]/.test(raw)) &&
      value >= 10 &&
      /[½¼¾]/.test(raw)
    ) {
      return { reject: true, reason: 'fraction_inch_misread', uncertain: true }
    }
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

/**
 * R26/R27: structural OCR corruption shapes only — never fixed wrong-value lists
 * like `^12 cups` / `^145 mile` (those can be correct reads).
 */
export function textLooksOcrUncertain(text = '') {
  const s = String(text || '').trim()
  if (!s) return false
  // Liberation glued lumber (`2x4In`) — not clean `2 × 4 in`
  if (/\b\d+x\d+In\b/i.test(s)) return true
  // Percent used as fraction bar (`1%2 cups`)
  if (/\d\s*%\s*\d/.test(s)) return true
  // Digit glued to a letter before a measure unit (`1H mile`, `4H mile`)
  if (/\b\d+[A-Za-z]\s*(?:miles?|cups?|ins?\b|ft\b|lbs?\b)/i.test(s)) return true
  // Degree glyph standing in for feet (`5°10"`)
  if (/\d\s*°\s*\d/.test(s)) return true
  // Collapsed height inches with no feet mark (`510"`)
  if (/^\d{3,}\s*"$/.test(s)) return true
  // Lost primes → multi-space height (`6  2"`)
  if (/^\d\s{2,}\d\s*"?$/.test(s)) return true
  // Comma-quote inch junk (`21,"`) / `15, mile`
  if (/\d\s*,\s*"/.test(s) || /^\d+\s*,\s*miles?\b/i.test(s)) return true
  // Collapsed unicode primes without feet separator
  if (/[′″]/.test(s) && !/\d\s*[′']\s*\d/.test(s) && /\d{3,}/.test(s.replace(/\D/g, ''))) {
    return true
  }
  return false
}

function hasSpecialMeasureGlyphs(text = '') {
  return /[½¼¾⅓⅔⅛′″]/.test(String(text || ''))
}

function looksMeasureLike(text = '') {
  return /\b(?:cup|cups|mile|miles|inch|in\b|lb|oz|km|ml|¢|\$|£|°|\"|'|limit)\b/i.test(
    String(text || ''),
  )
}

/** Min per-character / symbol confidence from Tesseract word.symbols (R27). */
export function minSymbolConfidenceFromWords(words = []) {
  let min = Infinity
  let n = 0
  for (const w of words || []) {
    const syms = w?.symbols
    if (Array.isArray(syms) && syms.length) {
      for (const s of syms) {
        const c = Number(s?.confidence)
        if (!Number.isFinite(c)) continue
        n++
        if (c < min) min = c
      }
      continue
    }
    const c = Number(w?.confidence)
    if (!Number.isFinite(c)) continue
    n++
    if (c < min) min = c
  }
  return n ? min : null
}

/**
 * R28: narrow trusted measure shapes gated by high per-character confidence.
 * Not isCleanCertainForm — clean shape alone never wins; needs minSymbol ≥ 65.
 * Covers false+ cases: 79¢/lb, SPEED LIMIT 35, pack 6×330 ml.
 */
export function isHighConfTrustedMeasure(text, minSymbolConfidence) {
  const conf = Number(minSymbolConfidence)
  if (!Number.isFinite(conf) || conf < 65) return false
  const s = normalizeOcrText(String(text || '')).replace(/\s+/g, ' ').trim()
  if (!s || textLooksOcrUncertain(s)) return false
  if (/^\d{1,4}(?:[.,]\d+)?\s*¢\s*\/\s*lbs?$/i.test(s)) return true
  if (/^\$\d{1,4}(?:[.,]\d+)?\s*(?:\/\s*)?lbs?$/i.test(s)) return true
  if (/^\$?\d{1,4}(?:[.,]\d+)?\s*\/\s*lbs?$/i.test(s)) return true
  if (/^\d{1,2}\s*[×xX]\s*(?:250|330|355|375|440|500|750)\s*ml$/i.test(s)) return true
  if (/^SPEED\s+LIMIT\s+\d{2,3}$/i.test(s)) return true
  if (/^LIMIT\s+(?:5|10|15|20|25|30|35|40|45|50|55|60|65|70)$/i.test(s)) return true
  return false
}

/**
 * R27/R28: uncertain from per-character OCR confidence + glyph consistency.
 * Never “clean form ⇒ certain” (removed isCleanCertainForm).
 */
export function ocrLooksUncertain(ocr = {}) {
  if (!ocr) return false
  if (ocr.rejected) return true
  if (ocr.incompletePostedDigit) return true
  const win = String(ocr.text || '').trim()
  if (textLooksOcrUncertain(win)) return true

  const before = String(ocr.beforeText || '')
  const after = String(ocr.afterText || ocr.text || '')
  const glyphLost =
    !!(before && win && hasSpecialMeasureGlyphs(before) && !hasSpecialMeasureGlyphs(win))
  // Glyph loss: had ½/′/″ then winning text lost them → corrupt
  if (glyphLost) return true
  if (textLooksOcrUncertain(after) && after === win) return true

  const minSym = Number(ocr.minSymbolConfidence)
  // High per-char conf + trusted grocery/pack/speed shape → not uncertain
  // (dual-pass Ib/llb noise must not false+ 79¢/lb / LIMIT 35 / 6×330 ml)
  if (isHighConfTrustedMeasure(win, minSym)) return false

  const beforeN = normalizeOcrText(before)
  const afterN = normalizeOcrText(after || win)
  const bDig = beforeN.replace(/[^\d]/g, '')
  const aDig = afterN.replace(/[^\d]/g, '')
  const winDig = normalizeOcrText(win).replace(/[^\d]/g, '')

  // Dual-pass numeric drift — only when winning digits also disagree with a pass
  // (ignore preprocess noise that still yields the same winning measure)
  if (
    beforeN &&
    afterN &&
    beforeN !== afterN &&
    looksMeasureLike(beforeN) &&
    looksMeasureLike(afterN)
  ) {
    if (bDig && aDig && bDig !== aDig) {
      if (hasSpecialMeasureGlyphs(before) || hasSpecialMeasureGlyphs(after)) return true
      if (winDig && winDig !== bDig && winDig !== aDig) return true
      if (
        winDig &&
        (winDig === bDig || winDig === aDig) &&
        (bDig.length !== aDig.length || Number(bDig) !== Number(aDig))
      ) {
        // Winner matches one pass; other pass drifted — flag only if glyphs involved
        // or the drift looks like fraction corruption (length jump on measure)
        if (hasSpecialMeasureGlyphs(before) || hasSpecialMeasureGlyphs(after)) return true
      } else if (!winDig || (winDig !== bDig && winDig !== aDig)) {
        return true
      }
    }
  }

  const wc = Number(ocr.minWordConfidence ?? ocr.wordConfidence)
  const mean = Number(ocr.meanConfidence ?? ocr.confidence)
  const conf = Number.isFinite(minSym) ? minSym : wc
  const digitDrift = !!(bDig && aDig && bDig !== aDig && winDig && winDig !== bDig && winDig !== aDig)

  // Per-character / word confidence — never short-circuit as “clean form certain”
  // (R28 isHighConfTrustedMeasure already covers 79¢/lb when minSymbol ≥ 65)
  if (Number.isFinite(conf) && conf > 0 && conf < 40 && win) {
    if (digitDrift || glyphLost || textLooksOcrUncertain(win) || !looksMeasureLike(win)) {
      return true
    }
  }
  if (Number.isFinite(wc) && wc > 0 && wc < 42 && looksMeasureLike(win) && win) {
    if (digitDrift || glyphLost || textLooksOcrUncertain(win)) return true
  }
  if (
    Number.isFinite(minSym) &&
    minSym > 0 &&
    minSym < 55 &&
    looksMeasureLike(win) &&
    win &&
    (digitDrift || glyphLost)
  ) {
    return true
  }
  if (
    Number.isFinite(mean) &&
    mean > 0 &&
    mean < 50 &&
    looksMeasureLike(win) &&
    digitDrift
  ) {
    return true
  }
  return false
}

if (typeof window !== 'undefined') {
  window.CAMetricOcrNormalize = {
    normalizeOcrText,
    filterOcrWords,
    ocrSanityCheck,
    preprocessOcrCanvas,
    looksLikeMeasurement,
    isEnglishOcrLocale,
    textLooksOcrUncertain,
    ocrLooksUncertain,
    isHighConfTrustedMeasure,
    minSymbolConfidenceFromWords,
    OCR_CHAR_WHITELIST,
  }
}
