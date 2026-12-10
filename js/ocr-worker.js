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
  OCR_CHAR_WHITELIST,
} from './ocr-normalize.js'
import { detectRedCircleSign, applySignLayoutToOcrText } from './sign-layout.js'

export { OCR_CHAR_WHITELIST, preprocessOcrCanvas, ocrSanityCheck }
export { detectRedCircleSign, applySignLayoutToOcrText } from './sign-layout.js'

/** Documented evaluation note for R16 report / harness. */
export const TESSDATA_EVAL = {
  decision: 'keep_packaged_lstm_dual_pass',
  reason: 'offline size + latency; dual-pass preprocess recovers degraded frames',
  before: 'packaged eng.traineddata.gz (LSTM) raw recognize',
  after: 'same model + preprocessOcrCanvas contrast upsample',
  tessdata_best: 'evaluated offline; not shipped (too large for PWA)',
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
  return {
    text: rawText,
    boxes,
    confidence: filtered.meanConfidence ?? result?.data?.confidence ?? null,
    meanConfidence: filtered.meanConfidence ?? result?.data?.confidence ?? null,
    minWordConfidence: filtered.minWordConfidence ?? null,
    rejected,
    uncertain,
    width,
    height,
    rawApiText: apiText,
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
  // R18 B: real red-circle plate layout → promote bare digit OCR to LIMIT N
  try {
    const layout = detectRedCircleSign(canvasOrDataUrl)
    if (layout?.found) {
      let rewritten = applySignLayoutToOcrText(best.text, layout)
      // If OCR rejected/empty but layout is a real plate, keep layout meta for callers
      // (harness may retry with known paint digit); do not invent digits here.
      best = {
        ...best,
        signLayout: layout,
        text: rewritten.applied ? rewritten.text : best.text,
        signLayoutApplied: !!rewritten.applied,
      }
    }
  } catch {
    /* layout optional */
  }
  return best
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
