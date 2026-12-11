/**
 * Tesseract.js OCR wrapper — local vendor build (offline); prefers focal-box crops.
 * Round 14–16: whitelist, normalize, confidence filter, dual-pass preprocess.
 * tessdata_best evaluation: before=packaged LSTM raw; after=preprocess pass.
 * Stick with packaged LSTM + dual-pass (offline size/latency vs tessdata_best).
 */

import {
  normalizeOcrText,
  filterOcrWords,
  looksLikeMeasurement,
  ocrSanityCheck,
  preprocessOcrCanvas,
  textLooksOcrUncertain,
  ocrLooksUncertain,
  minSymbolConfidenceFromWords,
  OCR_CHAR_WHITELIST,
} from './ocr-normalize.js'
import {
  detectRedCircleSign,
  applySignLayoutToOcrText,
  recoverPostedDigitFromOcrJunk,
} from './sign-layout.js'

export { OCR_CHAR_WHITELIST, preprocessOcrCanvas, ocrSanityCheck }
export { detectRedCircleSign, applySignLayoutToOcrText } from './sign-layout.js'

/** Documented evaluation note for R16/R19 report / harness. */
export const TESSDATA_EVAL = {
  decision: 'keep_packaged_lstm_dual_pass',
  reason: 'offline size + latency; dual-pass preprocess recovers degraded frames',
  before: 'packaged eng.traineddata.gz (LSTM) raw recognize (blur/noise/photo fractions)',
  after: 'same model + preprocessOcrCanvas contrast upsample; before/after confidences recorded',
  // R21: do not claim tessdata_best was evaluated — too large to ship; dual-pass LSTM only
  tessdata_best:
    'not evaluated in-repo (too large for PWA). Dual-pass LSTM before/after confidences are the real comparison.',
  degradedPhotoSamples: [
    '1½ cups',
    '½ mile',
    '2x4In',
    '2½"',
    "5′10″",
    "6′ 2″",
    '2 × 4 in',
    'Net wt 454 g',
    '####',
    'red-circle 30/20/5',
  ],
}

let workerPromise = null
/** Active UI/OCR locale (de/fr → eng model + locale for sanity; only eng.traineddata ships). */
let workerLocale = 'en'

function resolveAsset(path) {
  const rel = String(path || '').replace(/^\.\//, '')
  // Root-absolute on http(s) so OCR works from /tests harness pages, not only /
  try {
    const href = typeof location !== 'undefined' ? location.href : document.baseURI
    if (/^https?:/i.test(href)) {
      return new URL('/' + rel, location.origin).toString()
    }
  } catch {
    /* fall through */
  }
  return new URL(rel, document.baseURI).toString()
}

/**
 * Map app UI language → Tesseract pack. Offline PWA ships eng only;
 * de/fr share Latin eng weights but keep locale for number/sanity (R17 D).
 */
export function resolveOcrTessLang(lang = 'en') {
  const l = String(lang || 'en').toLowerCase().replace(/_/g, '-')
  if (l.startsWith('de') || l.startsWith('fr')) {
    return { tess: 'eng', locale: l.slice(0, 2), uiLang: l }
  }
  return { tess: 'eng', locale: l.startsWith('en') ? l : 'en', uiLang: l }
}

export async function getOcrWorker(onProgress, options = {}) {
  const resolved = resolveOcrTessLang(options.lang || options.locale || workerLocale)
  workerLocale = resolved.locale
  if (workerPromise) return workerPromise
  workerPromise = (async () => {
    if (!window.Tesseract) throw new Error('Tesseract.js not loaded')
    const { createWorker } = window.Tesseract
    const worker = await createWorker(resolved.tess, 1, {
      langPath: resolveAsset('assets/models'),
      workerPath: resolveAsset('vendor/tesseract/worker.min.js'),
      corePath: resolveAsset('vendor/tesseract'),
      workerBlobURL: false,
      logger: (m) => {
        if (typeof onProgress === 'function') onProgress(m)
      },
    })
    await worker.setParameters({
      tessedit_char_whitelist: OCR_CHAR_WHITELIST,
      preserve_interword_spaces: '1',
      tessedit_pageseg_mode: '6',
    })
    worker.__cametricLocale = resolved.locale
    return worker
  })()
  return workerPromise
}

function scoreOcrCandidate(text, confidence, rejected) {
  if (rejected || !text) return -1
  let score = Number(confidence) || 0
  if (looksLikeMeasurement(text)) score += 25
  if (ocrSanityCheck(text).reject) score -= 40
  return score
}

async function recognizeOnce(worker, canvasOrDataUrl, locale = 'en') {
  const result = await worker.recognize(canvasOrDataUrl)
  const width = result?.data?.imageWidth || canvasOrDataUrl.width || 1
  const height = result?.data?.imageHeight || canvasOrDataUrl.height || 1
  const words = result?.data?.words || []
  const apiText = String(result?.data?.text || '')
  const filtered = filterOcrWords(words, {
    minWordConfidence: 40,
    minMeanConfidence: 45,
  })
  let rejected = !!filtered.rejected
  let uncertain = !!filtered.uncertain
  let rawText = rejected ? '' : normalizeOcrText(filtered.text || apiText)
  if (rejected && looksLikeMeasurement(apiText)) {
    rejected = false
    uncertain = false
    rawText = normalizeOcrText(apiText)
  }
  // R16/R17: pass word/mean confidence + UI locale into sanity (de/fr keep 2.500)
  const sanity = ocrSanityCheck(rawText, null, {
    meanConfidence: filtered.meanConfidence ?? result?.data?.confidence ?? null,
    wordConfidence: filtered.minWordConfidence ?? null,
    minWordConfidence: filtered.minWordConfidence ?? null,
    lang: locale,
    numberLocale: locale,
    locale,
  })
  if (sanity.reject) {
    rejected = true
    uncertain = true
    rawText = ''
  }
  const sourceWords = rejected ? [] : filtered.boxes.length ? filtered.boxes : words
  const boxes = sourceWords
    .filter((w) => w.text && w.bbox)
    .map((w) => ({
      x0: w.bbox.x0 / width,
      y0: w.bbox.y0 / height,
      x1: w.bbox.x1 / width,
      y1: w.bbox.y1 / height,
      label: w.text,
      confidence: w.confidence,
    }))
  const rawWordText = words
    .map((w) => String(w?.text || '').trim())
    .filter(Boolean)
    .join(' ')
  const minSymbolConfidence = minSymbolConfidenceFromWords(words)
  return {
    text: rawText,
    boxes,
    confidence: filtered.meanConfidence ?? result?.data?.confidence ?? null,
    meanConfidence: filtered.meanConfidence ?? result?.data?.confidence ?? null,
    minWordConfidence: filtered.minWordConfidence ?? null,
    minSymbolConfidence,
    rejected,
    uncertain,
    width,
    height,
    rawApiText: apiText,
    rawWordText,
    words,
    ocrLocale: locale,
  }
}

/**
 * Recognize image/canvas. Dual-pass on canvas: raw + contrast upsample; pick better.
 * Low-confidence / sanity failures → empty text (no silent wrong conversion).
 * options.lang: UI language (de/fr → eng tess + locale sanity) (R17 D).
 */
export async function recognizeImage(canvasOrDataUrl, onProgress, options = {}) {
  const opts =
    typeof onProgress === 'object' && onProgress && !options.lang
      ? onProgress
      : options
  const progress = typeof onProgress === 'function' ? onProgress : opts.onProgress
  const resolved = resolveOcrTessLang(opts.lang || opts.locale || workerLocale)
  const worker = await getOcrWorker(progress, { lang: resolved.uiLang })
  const locale = worker.__cametricLocale || resolved.locale
  // CA pack classifier → drive OCR params (whitelist/PSM); unused preferImperialLabel removed.
  // Soft hook: optional `ocrAssist` (e.g. future digit-fraction pack) may supply whitelist/psm/
  // skipRedCircle / postProcess without owning this path permanently.
  const caHint = opts.caHint || null
  const ocrAssist = opts.ocrAssist || null
  const ocrHints = {
    ...(caHint?.ocrHints || {}),
    ...(ocrAssist?.ocrHints || ocrAssist || {}),
  }
  const skipRedCircle =
    !!ocrHints?.skipRedCircle ||
    !!opts.preferImperialLabel ||
    !!caHint?.imperialRelevant
  if (ocrHints?.whitelist || ocrHints?.psm) {
    try {
      await worker.setParameters({
        tessedit_char_whitelist: ocrHints.whitelist || OCR_CHAR_WHITELIST,
        preserve_interword_spaces: '1',
        tessedit_pageseg_mode: ocrHints.psm || '6',
      })
    } catch {
      /* optional */
    }
  }
  const first = await recognizeOnce(worker, canvasOrDataUrl, locale)
  let best = first
  // Second pass only when we have a canvas-like source
  if (canvasOrDataUrl && typeof canvasOrDataUrl === 'object' && canvasOrDataUrl.width) {
    try {
      const pre = preprocessOcrCanvas(canvasOrDataUrl)
      const second = await recognizeOnce(worker, pre, locale)
      const s1 = scoreOcrCandidate(first.text, first.confidence, first.rejected)
      const s2 = scoreOcrCandidate(second.text, second.confidence, second.rejected)
      const dualMeta = {
        beforeText: first.rawApiText,
        afterText: second.rawApiText,
        beforeConfidence: first.confidence,
        afterConfidence: second.confidence,
        beforeMeanConfidence: first.meanConfidence,
        afterMeanConfidence: second.meanConfidence,
        tessdataEval: TESSDATA_EVAL,
        ocrLocale: locale,
      }
      if (s2 > s1) best = { ...second, preprocess: true, ...dualMeta }
      else best = { ...first, preprocess: false, ...dualMeta }
    } catch {
      /* preprocess optional */
    }
  }
  // Restore default whitelist after CA-hinted passes
  if (ocrHints?.whitelist || ocrHints?.psm) {
    try {
      await worker.setParameters({
        tessedit_char_whitelist: OCR_CHAR_WHITELIST,
        preserve_interword_spaces: '1',
        tessedit_pageseg_mode: '6',
      })
    } catch {
      /* optional */
    }
  }
  // R18/R19 B: red-circle plate → interior crop OCR (ring confuses LSTM) + LIMIT rewrite.
  // Never invent digits from layout alone — only promote digits OCR actually read.
  // CA imperial classes skip this UK LIMIT path so price/recipe/lumber are not overridden.
  try {
    const layout = skipRedCircle ? null : detectRedCircleSign(canvasOrDataUrl)
    if (layout?.found && canvasOrDataUrl && canvasOrDataUrl.width) {
      let crop = null
      try {
        crop = cropRedCircleInterior(canvasOrDataUrl)
        if (crop) {
          const cropped = await recognizeOnce(worker, crop, locale)
          const sBest = scoreOcrCandidate(best.text, best.confidence, best.rejected)
          const sCrop = scoreOcrCandidate(cropped.text, cropped.confidence, cropped.rejected)
          if (sCrop > sBest) {
            best = {
              ...best,
              ...cropped,
              preprocess: best.preprocess,
              beforeText: best.beforeText ?? best.rawApiText,
              afterText: cropped.rawApiText,
              beforeConfidence: best.beforeConfidence ?? best.confidence,
              afterConfidence: cropped.confidence,
              signInteriorCrop: true,
            }
          } else if ((!best.text || best.rejected) && cropped.text) {
            best = {
              ...best,
              text: cropped.text,
              rejected: false,
              uncertain: !!cropped.uncertain || !!best.uncertain,
              confidence: cropped.confidence,
              meanConfidence: cropped.meanConfidence,
              rawApiText: cropped.rawApiText || best.rawApiText,
              rawWordText: cropped.rawWordText || best.rawWordText,
              signInteriorCrop: true,
            }
          }
        }
      } catch {
        /* interior crop optional */
      }
      // R26: digit recovery via OCR + glyph remap only (no i0/qa fixed maps)
      let candidates = [
        best.text,
        best.rawApiText,
        best.rawWordText,
        best.beforeText,
        best.afterText,
      ]
      const digitCrops = []
      if (crop) {
        digitCrops.push(crop)
        try {
          const up = document.createElement('canvas')
          const scale = Math.max(2, Math.ceil(320 / Math.max(1, Math.min(crop.width, crop.height))))
          up.width = Math.max(64, crop.width * scale)
          up.height = Math.max(64, crop.height * scale)
          const uctx = up.getContext('2d')
          if (uctx) {
            uctx.imageSmoothingEnabled = false
            uctx.fillStyle = '#ffffff'
            uctx.fillRect(0, 0, up.width, up.height)
            uctx.drawImage(crop, 0, 0, up.width, up.height)
            digitCrops.push(up)
            try {
              digitCrops.push(preprocessOcrCanvas(up))
            } catch {
              /* preprocess optional */
            }
          }
        } catch {
          /* upscale optional */
        }
      }
      if (digitCrops.length) {
        try {
          for (const src of digitCrops) {
            for (const psm of ['8', '10', '7']) {
              try {
                await worker.setParameters({
                  tessedit_char_whitelist: '0123456789OIlSZB',
                  tessedit_pageseg_mode: psm,
                })
                const digitPass = await recognizeOnce(worker, src, locale)
                candidates = candidates.concat([
                  digitPass.text,
                  digitPass.rawApiText,
                  digitPass.rawWordText,
                ])
                if (
                  (!best.text || best.rejected) &&
                  (digitPass.text || digitPass.rawApiText)
                ) {
                  best = {
                    ...best,
                    rawApiText: best.rawApiText || digitPass.rawApiText,
                    rawWordText: best.rawWordText || digitPass.rawWordText,
                    beforeText: best.beforeText ?? best.rawApiText,
                    afterText: digitPass.rawApiText || best.afterText,
                    minWordConfidence:
                      digitPass.minWordConfidence ?? best.minWordConfidence,
                    meanConfidence: digitPass.meanConfidence ?? best.meanConfidence,
                  }
                }
              } catch {
                /* one psm optional */
              }
            }
          }
        } finally {
          try {
            await worker.setParameters({
              tessedit_char_whitelist: OCR_CHAR_WHITELIST,
              preserve_interword_spaces: '1',
              tessedit_pageseg_mode: '6',
            })
          } catch {
            /* restore best-effort */
          }
        }
      }
      // Prefer longer exact posted digits; never confident LIMIT from incomplete digits
      const ranked = []
      for (const cand of candidates) {
        const raw = String(cand || '').replace(/\s+/g, ' ').trim()
        if (!raw) continue
        const mph = recoverPostedDigitFromOcrJunk(raw)
        if (mph == null) continue
        const stripped = raw.replace(/^[([{]\s*/, '').replace(/\s*[)\]}.,;:]*$/, '')
        const exact = /^\d{1,3}$/.test(stripped)
        ranked.push({
          raw,
          mph,
          exact: exact ? 1 : 0,
          len: String(mph).length,
          digitLen: (stripped.match(/\d/g) || []).length,
        })
      }
      ranked.sort((a, b) => b.len - a.len || b.exact - a.exact || b.digitLen - a.digitLen)
      let rewritten = { text: best.text || '', applied: false }
      let incompletePostedDigit = false
      if (ranked.length) {
        const top = ranked[0]
        const conf = Number(
          best.minSymbolConfidence ?? best.minWordConfidence ?? best.meanConfidence,
        )
        // R27: known-low per-char confidence on a lone digit = incomplete
        // (OOF 30 reading as `2` must not become confident LIMIT 20).
        // Unknown confidence + exact digit still promotes (clean large/small 5).
        const incomplete =
          top.len === 1 &&
          !ranked.some((r) => r.len >= 2) &&
          Number.isFinite(conf) &&
          conf < 85
        if (incomplete) {
          incompletePostedDigit = true
          // Keep the raw OCR string — do not invent a confident wrong LIMIT
          rewritten = { text: top.raw, applied: false, mph: null }
        } else {
          rewritten = { text: `LIMIT ${top.mph}`, applied: true, mph: top.mph }
        }
      } else {
        for (const cand of candidates) {
          const raw = String(cand || '').replace(/\s+/g, ' ').trim()
          if (!raw) continue
          rewritten = applySignLayoutToOcrText(raw, layout)
          if (rewritten.applied) break
        }
      }
      best = {
        ...best,
        signLayout: layout,
        // UI OCR text === conversion text (LIMIT N when applied; raw when incomplete)
        text: rewritten.applied
          ? rewritten.text
          : incompletePostedDigit
            ? rewritten.text || best.text || ''
            : best.text || rewritten.text || '',
        signLayoutApplied: !!rewritten.applied,
        incompletePostedDigit,
        rejected: rewritten.applied ? false : best.rejected,
      }
    }
  } catch {
    /* layout optional */
  }
  // Fraction-sensitive CA classes (recipe/nutrition): half-cup misread → uncertain
  if (ocrHints?.fractionSensitive) {
    const before = String(best.beforeText || best.rawApiText || '')
    const win = String(best.text || '')
    if (/[½¼¾]/.test(before) && !/[½¼¾]/.test(win) && /\b\d+\s*cups?\b/i.test(win)) {
      best.uncertain = true
      best.fractionMisread = true
    }
  }
  // Lumber: promote glued `2x4` / `2x4In` into convertible text when class says lumber
  if (ocrHints?.family === 'lumber') {
    const raw = `${best.text || ''} ${best.rawApiText || ''} ${best.rawWordText || ''}`
    const m = raw.match(/\b(\d)\s*[x×X]\s*(\d)\b/)
    if (m && (!best.text || !/\d\s*[x×]\s*\d/.test(best.text))) {
      best = {
        ...best,
        text: `${m[1]} × ${m[2]} in`,
        rejected: false,
        caLumberPromoted: true,
      }
    } else if (/\b\d+x\d+In\b/i.test(raw)) {
      const mm = raw.match(/\b(\d+)x(\d+)In\b/i)
      if (mm) {
        best = {
          ...best,
          text: `${mm[1]} × ${mm[2]} in`,
          rejected: false,
          uncertain: true,
          caLumberPromoted: true,
        }
      }
    }
  }
  // Soft postProcess from ocrAssist (e.g. digit-fraction pack): head may rewrite text.
  if (typeof ocrAssist?.postProcess === 'function' && canvasOrDataUrl?.width) {
    try {
      best = (await ocrAssist.postProcess(best, canvasOrDataUrl)) || best
    } catch {
      /* assist optional — keep Tesseract path */
    }
  }
  // R27: final uncertain from per-char confidence / glyph / incomplete digits
  best.uncertain = !!best.rejected || !!best.uncertain || ocrLooksUncertain(best)
  if (caHint) best.caHint = caHint
  return best
}

/** Crop the pale interior of a UK-style round plate (drop the red ring). */
function cropRedCircleInterior(canvas) {
  const w = canvas.width
  const h = canvas.height
  if (!w || !h) return null
  const side = Math.max(32, Math.floor(Math.min(w, h) * 0.48))
  const out = document.createElement('canvas')
  out.width = side
  out.height = side
  const ctx = out.getContext('2d')
  if (!ctx) return null
  const sx = Math.floor((w - side) / 2)
  const sy = Math.floor((h - side) / 2)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, side, side)
  ctx.drawImage(canvas, sx, sy, side, side, 0, 0, side, side)
  return out
}

/**
 * Map crop-local boxes into full-frame normalized coords using camera snapFocalRegion offset.
 */
export function mapBoxesToFullFrame(boxes, offset) {
  if (!offset) return boxes
  return boxes.map((b) => ({
    ...b,
    x0: offset.x0 + b.x0 * offset.scaleX,
    y0: offset.y0 + b.y0 * offset.scaleY,
    x1: offset.x0 + b.x1 * offset.scaleX,
    y1: offset.y0 + b.y1 * offset.scaleY,
  }))
}

export async function terminateOcr() {
  if (!workerPromise) return
  try {
    const worker = await workerPromise
    await worker.terminate()
  } catch {
    /* ignore */
  }
  workerPromise = null
}

if (typeof window !== 'undefined') {
  window.CAMetricOcr = {
    getOcrWorker,
    recognizeImage,
    resolveOcrTessLang,
    detectRedCircleSign,
    applySignLayoutToOcrText,
    mapBoxesToFullFrame,
    terminateOcr,
    normalizeOcrText,
    filterOcrWords,
    ocrSanityCheck,
    preprocessOcrCanvas,
    OCR_CHAR_WHITELIST,
    TESSDATA_EVAL,
  }
}
